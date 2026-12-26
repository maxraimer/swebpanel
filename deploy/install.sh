#!/usr/bin/env bash
# Builds swebpanel from this repository and installs it as the systemd service "swebpanel".
#
#   ./deploy/install.sh                  build, then install (asks for the sudo password)
#   ./deploy/install.sh --public         also listen on all addresses over plain HTTP (a VM, a LAN)
#   ./deploy/install.sh --port 8800      the panel's port (default 8800)
#   ./deploy/install.sh --tools          also apt install nginx, certbot, ufw, fail2ban, PostgreSQL, MariaDB
#   ./deploy/install.sh --uninstall      remove the service and the program (data and settings stay)
#   ./deploy/install.sh --uninstall --purge   remove data, backups and settings too
#
# Run it as your own user, not as root: the build uses your Node.js and pnpm, then only the
# installation itself runs through sudo. Running it again updates the panel; settings are kept.
#
# Layout: /opt/swebpanel (program and its own node), /etc/swebpanel/swebpanel.env (settings),
# /var/lib/swebpanel (database), /var/backups/swebpanel (backups), /etc/pam.d/swebpanel.
set -euo pipefail

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
stage="$repo/.deploy"
prefix=/opt/swebpanel
config_dir=/etc/swebpanel
env_file=$config_dir/swebpanel.env
unit=/etc/systemd/system/swebpanel.service
pam_file=/etc/pam.d/swebpanel
data_dir=/var/lib/swebpanel
backup_dir=/var/backups/swebpanel

port=8800
public=false
tools=false
action=install
purge=false
admin=${SUDO_USER:-${USER:-}}

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!!\033[0m %s\n' "$*" >&2; }
die() { printf '\033[1;31mxx\033[0m %s\n' "$*" >&2; exit 1; }

while [[ $# -gt 0 ]]; do
	case $1 in
		--port) port=${2:-}; shift 2 ;;
		--public) public=true; shift ;;
		--tools) tools=true; shift ;;
		--uninstall) action=uninstall; shift ;;
		--purge) purge=true; shift ;;
		--admin) admin=${2:-}; shift 2 ;;
		# Internal: the second half, run by sudo after the build.
		--from-stage) action=deploy; shift ;;
		-h|--help) sed -n '2,17p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
		*) die "Невідомий параметр: $1 (див. --help)" ;;
	esac
done

[[ $port =~ ^[0-9]+$ && $port -ge 1 && $port -le 65535 ]] || die "Невірний порт: $port"
[[ $admin =~ ^[a-z_][a-z0-9_-]{0,31}$ && $admin != root ]] || die "Вкажіть свій обліковий запис Linux: --admin <логін> (не root)"

# ---------------------------------------------------------------------------------------------
# Uninstall
if [[ $action == uninstall ]]; then
	if [[ $EUID -ne 0 ]]; then
		if [[ $purge == true ]]; then exec sudo -- "$0" --uninstall --purge; fi
		exec sudo -- "$0" --uninstall
	fi
	say "Зупиняю й прибираю сервіс swebpanel"
	systemctl disable --now swebpanel.service 2>/dev/null || true
	rm -f "$unit" "$pam_file"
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

# ---------------------------------------------------------------------------------------------
# Build, as the user who runs the script
if [[ $action == install ]]; then
	[[ $EUID -ne 0 ]] || die "Запустіть скрипт від свого користувача (без sudo): пароль sudo він попросить сам"
	command -v node >/dev/null || die "Не знайдено node (потрібен Node.js 26+)"
	command -v pnpm >/dev/null || die "Не знайдено pnpm"
	node_major=$(node -p 'process.versions.node.split(".")[0]')
	[[ $node_major -ge 26 ]] || die "Потрібен Node.js 26+, зараз $(node -v)"

	say "Встановлюю залежності"
	(cd "$repo" && pnpm install --frozen-lockfile)
	say "Збираю shared, server і web"
	(cd "$repo" && pnpm build)

	say "Готую пакет у $stage"
	rm -rf "$stage"
	mkdir -p "$stage/bin"
	(cd "$repo" && pnpm --filter swebpanel-server deploy --prod "$stage/server" >/dev/null)
	cp -r "$repo/web/dist" "$stage/web"
	# Its own copy of node: the service must not depend on nvm or on the user's PATH.
	cp "$(command -v node)" "$stage/bin/node"
	cp "$repo/deploy/swebpanel.service" "$repo/deploy/pam-swebpanel" "$stage/"
	if [[ -f "$repo/README.md" ]]; then cp "$repo/README.md" "$stage/"; fi

	args=(--from-stage --port "$port" --admin "$admin")
	if [[ $public == true ]]; then args+=(--public); fi
	if [[ $tools == true ]]; then args+=(--tools); fi
	say "Встановлення потребує прав root"
	exec sudo -- "$0" "${args[@]}"
fi

# ---------------------------------------------------------------------------------------------
# Install, as root
[[ $EUID -eq 0 ]] || die "Ця частина виконується через sudo"
[[ -x "$stage/bin/node" && -f "$stage/server/dist/main.js" && -f "$stage/web/index.html" ]] || die "Немає зібраного пакета в $stage: запустіть скрипт без параметра --from-stage"
command -v python3 >/dev/null || die "Потрібен python3 (вхід через PAM і термінал): apt install python3"
command -v systemctl >/dev/null || die "Потрібен systemd"
getent passwd "$admin" >/dev/null || die "Немає облікового запису $admin"

if [[ $tools == true ]]; then
	say "Встановлюю інструменти, якими керує панель"
	apt-get update
	DEBIAN_FRONTEND=noninteractive apt-get install -y nginx certbot python3-certbot-nginx ufw fail2ban postgresql mariadb-server
fi

say "Копіюю програму в $prefix"
rm -rf "$prefix.new"
mkdir -p "$prefix.new"
cp -r "$stage/server" "$stage/web" "$stage/bin" "$prefix.new/"
if [[ -f "$stage/README.md" ]]; then cp "$stage/README.md" "$prefix.new/"; fi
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
CONF
	umask 022
fi

if [[ ! -f "$pam_file" ]]; then
	say "Створюю $pam_file"
	install -m 644 "$stage/pam-swebpanel" "$pam_file"
fi

install -m 644 "$stage/swebpanel.service" "$unit"
systemctl daemon-reload

say "Перезапускаю сервіс"
systemctl stop swebpanel.service 2>/dev/null || true
rm -rf "$prefix.old"
if [[ -d $prefix ]]; then mv "$prefix" "$prefix.old"; fi
mv "$prefix.new" "$prefix"
systemctl enable --now swebpanel.service >/dev/null 2>&1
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
echo "    Вхід: обліковий запис $admin, його пароль Linux і код 2FA (налаштування — при першому вході)."
if [[ ${#missing[@]} -gt 0 ]]; then
	echo
	warn "Не встановлено: ${missing[*]}. Відповідні розділи панелі покажуть це; встановити все: ./deploy/install.sh --tools"
fi
