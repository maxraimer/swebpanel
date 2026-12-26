#!/usr/bin/env bash
# Installs swebpanel from a built package (this script sits next to server/, web/ and bin/node)
# as the systemd service "swebpanel". Run as root; deploy/install.sh (from the repository) and
# deploy/get.sh (from a release) both end here.
#
#   setup.sh                      install or update
#   setup.sh --public             listen on every address over plain HTTP (a VM, a trusted LAN)
#   setup.sh --port 8800          the panel's port (default 8800)
#   setup.sh --admin <login>      the Linux account allowed in first (default: the one that ran sudo)
#   setup.sh --tools              also apt install nginx, certbot, ufw, fail2ban, PostgreSQL, MariaDB
#   setup.sh --uninstall [--purge]   remove the service (with --purge also data, backups, settings)
#
# Layout: /opt/swebpanel (program and its own node), /etc/swebpanel/swebpanel.env (settings),
# /var/lib/swebpanel (database), /var/backups/swebpanel (backups), /etc/pam.d/swebpanel.
set -euo pipefail

stage=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
prefix=/opt/swebpanel
config_dir=/etc/swebpanel
env_file=$config_dir/swebpanel.env
unit=/etc/systemd/system/swebpanel.service
update_env=$config_dir/update.env
update_units=(swebpanel-update.service swebpanel-update.timer)
pam_file=/etc/pam.d/swebpanel
data_dir=/var/lib/swebpanel
backup_dir=/var/backups/swebpanel

port=8800
public=false
tools=false
action=install
purge=false
admin=${SUDO_USER:-}
args=("$@")

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!!\033[0m %s\n' "$*" >&2; }
die() { printf '\033[1;31mxx\033[0m %s\n' "$*" >&2; exit 1; }

while [[ $# -gt 0 ]]; do
	case $1 in
		--port) port=${2:-}; shift 2 ;;
		--public) public=true; shift ;;
		--tools) tools=true; shift ;;
		--admin) admin=${2:-}; shift 2 ;;
		--uninstall) action=uninstall; shift ;;
		--purge) purge=true; shift ;;
		-h|--help) sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
		*) die "Невідомий параметр: $1 (див. --help)" ;;
	esac
done

if [[ $action == uninstall ]]; then
	[[ $EUID -eq 0 ]] || die "Запустіть від root: sudo $0 --uninstall"
	say "Зупиняю й прибираю сервіс swebpanel"
	systemctl disable --now swebpanel-update.timer swebpanel.service 2>/dev/null || true
	rm -f "$unit" "$pam_file" "/etc/systemd/system/${update_units[0]}" "/etc/systemd/system/${update_units[1]}"
	systemctl daemon-reload
	rm -rf "$prefix"
	if [[ $purge == true ]]; then
		say "Видаляю дані, резервні копії й налаштування"
		rm -rf "$data_dir" "$backup_dir" "$config_dir"
	else
		say "Дані ($data_dir), копії ($backup_dir) і налаштування ($config_dir) лишилися"
	fi
	exit 0
fi

[[ $EUID -eq 0 ]] || die "Запустіть від root: sudo $0"
# The install stops the panel halfway. A session that dies then (the panel's own terminal is killed
# with the panel, an SSH connection drops) would leave the update unfinished: run it as a systemd unit.
if [[ -z ${SWEBPANEL_DETACHED:-} ]] && command -v systemd-run >/dev/null; then
	exec systemd-run --pipe --wait --collect --quiet --setenv=SWEBPANEL_DETACHED=1 "--setenv=SUDO_USER=${SUDO_USER:-}" "$stage/setup.sh" "${args[@]}"
fi
[[ $port =~ ^[0-9]+$ && $port -ge 1 && $port -le 65535 ]] || die "Невірний порт: $port"
# On update the settings file already names the admin.
if [[ ! -f $env_file ]]; then
	[[ -n $admin ]] || die "Вкажіть обліковий запис Linux, який першим отримає доступ: --admin <логін> (запуск через sudo підставляє його сам)"
	[[ $admin =~ ^[a-z_][a-z0-9_-]{0,31}$ && $admin != root ]] || die "--admin: потрібен звичайний обліковий запис Linux, не root"
	getent passwd "$admin" >/dev/null || die "Немає облікового запису $admin: створіть його (adduser $admin) і дайте пароль"
fi

[[ -x "$stage/bin/node" && -f "$stage/server/dist/main.js" && -f "$stage/web/index.html" ]] || die "Поруч зі скриптом немає зібраної панелі ($stage)"
[[ $(uname -m) == x86_64 ]] || die "Пакет зібрано для x86_64, а цей сервер — $(uname -m)"
"$stage/bin/node" --version >/dev/null 2>&1 || die "Node.js з пакета не запускається на цій системі (потрібна Ubuntu 24.04 або новіша)"
command -v python3 >/dev/null || die "Потрібен python3 (вхід через PAM і термінал): apt install python3"
command -v systemctl >/dev/null || die "Потрібен systemd"

if [[ $tools == true ]]; then
	say "Встановлюю інструменти, якими керує панель"
	apt-get update
	DEBIAN_FRONTEND=noninteractive apt-get install -y nginx certbot python3-certbot-nginx ufw fail2ban postgresql mariadb-server
fi

say "Копіюю програму в $prefix"
rm -rf "$prefix.new"
mkdir -p "$prefix.new"
cp -r "$stage/server" "$stage/web" "$stage/bin" "$stage/setup.sh" "$prefix.new/"
for extra in README.md VERSION get.sh update.sh; do
	if [[ -f "$stage/$extra" ]]; then cp "$stage/$extra" "$prefix.new/"; fi
done
chown -R root:root "$prefix.new"
chmod -R go-w "$prefix.new"

mkdir -p "$data_dir" "$backup_dir" "$config_dir"
chmod 700 "$data_dir" "$backup_dir" "$config_dir"

if [[ -f "$env_file" ]]; then
	say "Налаштування $env_file уже є: залишаю як є"
	if [[ $public == true ]]; then warn "--public не застосовано до наявного файлу: змініть HOST і COOKIE_SECURE у $env_file вручну"; fi
else
	say "Створюю $env_file"
	if [[ $public == true ]]; then
		host=0.0.0.0
		cookie_secure=false
	else
		host=127.0.0.1
		cookie_secure=true
	fi
	umask 077
	cat > "$env_file" <<CONF
# swebpanel settings. After a change: systemctl restart swebpanel
# 127.0.0.1 — only through a reverse proxy (nginx with HTTPS) or an SSH tunnel; 0.0.0.0 — every address.
HOST=$host
PORT=$port
# true when the panel is opened over HTTPS (behind nginx). false only for plain HTTP in a VM or LAN.
COOKIE_SECURE=$cookie_secure
# The account allowed into the panel on first start; more are added on the Users page.
PANEL_INITIAL_ADMIN=$admin
PAM_SERVICE=swebpanel
DATA_DIR=$data_dir
BACKUP_DIR=$backup_dir
WEB_DIST=$prefix/web
# Extra folders searched for SQLite files, comma-separated (/var/www and /srv are always searched).
#SQLITE_ROOTS=/home/app/data
# MongoDB admin connection (a user with the root role): the panel then manages its databases.
#MONGO_URI=mongodb://swebpanel:password@127.0.0.1:27017/?authSource=admin
CONF
	umask 022
fi

if [[ ! -f "$pam_file" ]]; then
	say "Створюю $pam_file"
	install -m 644 "$stage/pam-swebpanel" "$pam_file"
fi

install -m 644 "$stage/swebpanel.service" "$unit"
# Nightly check for a new release (see update.sh). Packages built before it existed don't have the units.
if [[ -f "$stage/${update_units[0]}" && -f "$stage/${update_units[1]}" ]]; then
	install -m 644 "$stage/${update_units[0]}" "$stage/${update_units[1]}" /etc/systemd/system/
	if [[ ! -f $update_env ]]; then
		say "Створюю $update_env"
		umask 077
		cat > "$update_env" <<CONF
# Automatic updates: swebpanel-update.timer checks GitHub for a new release every night.
# false - only look, never install (the timer can also be stopped: systemctl disable --now swebpanel-update.timer)
AUTO_UPDATE=true
# A token that can read the repository's releases (fine-grained, Contents: read). Needed while the repository is private.
#GITHUB_TOKEN=github_pat_...
CONF
		umask 022
	fi
fi
systemctl daemon-reload

say "Перезапускаю сервіс"
systemctl stop swebpanel.service 2>/dev/null || true
rm -rf "$prefix.old"
if [[ -d $prefix ]]; then mv "$prefix" "$prefix.old"; fi
mv "$prefix.new" "$prefix"
systemctl enable --now swebpanel.service >/dev/null 2>&1
if [[ -f /etc/systemd/system/${update_units[1]} ]]; then systemctl enable --now "${update_units[1]}" >/dev/null 2>&1 || true; fi
sleep 2

if ! systemctl is-active --quiet swebpanel.service; then
	warn "Сервіс не запустився. Останні рядки журналу:"
	journalctl -u swebpanel.service -n 30 --no-pager >&2 || true
	if [[ -d $prefix.old ]]; then
		warn "Повертаю попередню версію"
		rm -rf "$prefix"
		mv "$prefix.old" "$prefix"
		systemctl restart swebpanel.service || true
	fi
	exit 1
fi
rm -rf "$prefix.old"

# Missing tools only limit their sections of the panel.
missing=()
for tool in nginx certbot ufw fail2ban-client psql mariadb; do
	command -v "$tool" >/dev/null || missing+=("$tool")
done

listen_host=$(sed -n 's/^HOST=//p' "$env_file")
listen_port=$(sed -n 's/^PORT=//p' "$env_file")
echo
say "swebpanel працює (systemctl status swebpanel, journalctl -u swebpanel -f)"
if [[ $listen_host == 127.0.0.1 ]]; then
	echo "    Адреса: http://127.0.0.1:$listen_port — доступна лише з самого сервера."
	echo "    Ззовні: SSH-тунель (ssh -L $listen_port:127.0.0.1:$listen_port <сервер>) або nginx з HTTPS."
else
	for address in $(hostname -I); do
		if [[ $address == *:* ]]; then continue; fi
		echo "    Адреса: http://$address:$listen_port"
	done
	echo "    Звичайний HTTP без шифрування: так можна лише у віртуалці чи довіреній мережі."
fi
admin_login=$(sed -n 's/^PANEL_INITIAL_ADMIN=//p' "$env_file")
echo "    Вхід: обліковий запис ${admin_login:-з доступом до панелі}, його пароль Linux і код 2FA (налаштування — при першому вході)."
echo "    Оновлення: щоночі автоматично (журнал: journalctl -u swebpanel-update; налаштування: $update_env)"
echo "    Видалити: sudo $prefix/setup.sh --uninstall"
if [[ ${#missing[@]} -gt 0 ]]; then
	echo
	warn "Не встановлено: ${missing[*]}. Відповідні розділи панелі покажуть це; встановити все — той самий запуск з --tools"
fi
