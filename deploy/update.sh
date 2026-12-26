#!/usr/bin/env bash
# Checks GitHub for a newer swebpanel release and installs it: get.sh downloads it and checks the
# sum, setup.sh installs it and brings the old version back if the new one doesn't start.
# swebpanel-update.timer runs this every night. Settings: /etc/swebpanel/update.env
#   AUTO_UPDATE=true|false   false: only look, never install
#   GITHUB_TOKEN=…           a token that can read the repository's releases (while it is private)
#
#   update.sh            check, install if newer
#   update.sh --check    only say whether a newer version exists
set -euo pipefail

main() {
	local prefix=${SWEBPANEL_PREFIX:-/opt/swebpanel}
	local conf=${SWEBPANEL_UPDATE_ENV:-/etc/swebpanel/update.env}
	local repo=${SWEBPANEL_REPO:-maxraimer/swebpanel}
	local api=${SWEBPANEL_API:-https://api.github.com}
	local check_only=false
	[[ ${1:-} == --check ]] && check_only=true

	local AUTO_UPDATE=true GITHUB_TOKEN=
	# shellcheck disable=SC1090
	[[ -f $conf ]] && source "$conf"

	local current
	current=$(cat "$prefix/VERSION" 2>/dev/null || sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$prefix/server/package.json" | head -1)
	[[ -n $current ]] || { echo "Не вдалося визначити встановлену версію ($prefix)" >&2; exit 1; }

	local headers=(-H 'Accept: application/vnd.github+json')
	[[ -n $GITHUB_TOKEN ]] && headers+=(-H "Authorization: Bearer $GITHUB_TOKEN")
	local tag
	tag=$(curl -fsSL --retry 2 --max-time 30 "${headers[@]}" "$api/repos/$repo/releases/latest" | python3 -c "import json,sys; print(json.load(sys.stdin)['tag_name'])") || {
		echo "Не вдалося дізнатися останній реліз $repo. Репозиторій приватний? Додайте GITHUB_TOKEN у $conf" >&2
		exit 1
	}
	local latest=${tag#v}

	# Only forward: a version that sorts above the installed one (never a downgrade).
	if [[ $latest == "$current" || $(printf '%s\n%s\n' "$current" "$latest" | sort -V | tail -1) != "$latest" ]]; then
		echo "Оновлень немає (встановлено $current, останній реліз $latest)"
		exit 0
	fi
	echo "Є нова версія: $current → $latest"
	[[ $check_only == true ]] && exit 0
	if [[ $AUTO_UPDATE != true ]]; then
		echo "AUTO_UPDATE=$AUTO_UPDATE: не встановлюю"
		exit 0
	fi
	# exec: the folder this script lives in is replaced during the installation.
	exec env SWEBPANEL_VERSION="$tag" GITHUB_TOKEN="$GITHUB_TOKEN" bash "$prefix/get.sh"
}

main "$@"
exit
