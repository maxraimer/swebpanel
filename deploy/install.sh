#!/usr/bin/env bash
# Builds swebpanel from this repository and installs it as the systemd service "swebpanel".
# Run it as your own user: the build uses your Node.js and pnpm, then only the installation
# runs through sudo. Running it again updates the panel; settings and data are kept.
#
#   ./deploy/install.sh                  build and install (asks for the sudo password)
#   ./deploy/install.sh --public         listen on every address over plain HTTP (a VM, a LAN)
#   ./deploy/install.sh --port 8800      the panel's port (default 8800)
#   ./deploy/install.sh --tools          also apt install nginx, certbot, ufw, fail2ban, PostgreSQL, MariaDB
#   ./deploy/install.sh --uninstall [--purge]   remove the service (--purge: data and settings too)
#
# On a server without this repository use a release instead (see README: one command).
set -euo pipefail

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)

case ${1:-} in
	-h|--help) sed -n '2,12p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
	--uninstall) exec sudo -- "$repo/deploy/setup.sh" "$@" ;;
esac
[[ $EUID -ne 0 ]] || { echo "Запустіть скрипт від свого користувача (без sudo): пароль sudo він попросить сам" >&2; exit 1; }

"$repo/deploy/package.sh" --no-pack
echo "==> Встановлення потребує прав root"
exec sudo -- "$repo/.deploy/swebpanel/setup.sh" --admin "$USER" "$@"
