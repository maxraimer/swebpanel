#!/usr/bin/env bash
# Installs or updates swebpanel from a GitHub release in one command:
#
#   curl -fsSL https://github.com/maxraimer/swebpanel/releases/latest/download/get.sh | sudo bash
#   curl -fsSL …/get.sh | sudo bash -s -- --public --tools
#
# Arguments go to setup.sh (--public, --port, --admin, --tools, --uninstall; see its --help).
# SWEBPANEL_VERSION=v0.1.0 installs that release instead of the latest one. While the repository
# is private, give a GitHub token that can read it: … | sudo GITHUB_TOKEN=ghp_… bash
set -euo pipefail

repo=maxraimer/swebpanel
asset=swebpanel-linux-x64.tar.gz
version=${SWEBPANEL_VERSION:-latest}
token=${GITHUB_TOKEN:-}

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mxx\033[0m %s\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "Потрібні права root: curl -fsSL …/get.sh | sudo bash"
[[ $(uname -m) == x86_64 ]] || die "Є лише пакет для x86_64, а цей сервер — $(uname -m)"
command -v curl >/dev/null || die "Потрібен curl: apt install curl"
command -v python3 >/dev/null || die "Потрібен python3: apt install python3"
command -v sha256sum >/dev/null || die "Потрібен sha256sum (coreutils)"

work=$(mktemp -d /tmp/swebpanel-get.XXXXXX)
trap 'rm -rf "$work"' EXIT

# Public repository: plain release links. Private: the API with the token.
download() {
	local name=$1 target=$2
	if [[ -z $token ]]; then
		local base="https://github.com/$repo/releases"
		local url
		if [[ $version == latest ]]; then url="$base/latest/download/$name"; else url="$base/download/$version/$name"; fi
		curl -fsSL --retry 3 -o "$target" "$url" || die "Не вдалося завантажити $name. Якщо репозиторій приватний, передайте GITHUB_TOKEN"
		return
	fi
	local release="https://api.github.com/repos/$repo/releases/$([[ $version == latest ]] && echo latest || echo "tags/$version")"
	local id
	id=$(curl -fsSL -H "Authorization: Bearer $token" -H 'Accept: application/vnd.github+json' "$release" \
		| python3 -c "import json,sys; print(next(a['id'] for a in json.load(sys.stdin)['assets'] if a['name'] == sys.argv[1]))" "$name") \
		|| die "Немає $name у релізі $version (або токен не має доступу до $repo)"
	curl -fsSL --retry 3 -H "Authorization: Bearer $token" -H 'Accept: application/octet-stream' -o "$target" "https://api.github.com/repos/$repo/releases/assets/$id" \
		|| die "Не вдалося завантажити $name"
}

say "Завантажую swebpanel ($version)"
download "$asset" "$work/$asset"
download "$asset.sha256" "$work/$asset.sha256"
(cd "$work" && sha256sum --check --quiet "$asset.sha256") || die "Контрольна сума не збігається: архів пошкоджений"

tar -xzf "$work/$asset" -C "$work"
say "Встановлюю версію $(cat "$work/swebpanel/VERSION" 2>/dev/null || echo '?')"
"$work/swebpanel/setup.sh" "$@"
