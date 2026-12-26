#!/usr/bin/env bash
# Builds swebpanel into a self-contained package: server with production dependencies, the
# built web app, its own copy of node and setup.sh. Needs Node.js 26+ and pnpm.
#
#   deploy/package.sh             build into .deploy/swebpanel and pack dist/swebpanel-linux-x64.tar.gz
#   deploy/package.sh --no-pack   only build the folder (deploy/install.sh uses it)
set -euo pipefail

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
stage="$repo/.deploy/swebpanel"
out="$repo/dist"
pack=true
[[ ${1:-} == --no-pack ]] && pack=false

say() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mxx\033[0m %s\n' "$*" >&2; exit 1; }

command -v node >/dev/null || die "Не знайдено node (потрібен Node.js 26+)"
command -v pnpm >/dev/null || die "Не знайдено pnpm"
[[ $(node -p 'process.versions.node.split(".")[0]') -ge 26 ]] || die "Потрібен Node.js 26+, зараз $(node -v)"
[[ $(uname -m) == x86_64 ]] || die "Пакет збирається лише на x86_64"

say "Встановлюю залежності"
(cd "$repo" && pnpm install --frozen-lockfile)
say "Збираю shared, server і web"
(cd "$repo" && pnpm build)

say "Готую пакет у $stage"
rm -rf "$stage"
mkdir -p "$stage/bin"
(cd "$repo" && pnpm --filter swebpanel-server deploy --prod "$stage/server" >/dev/null)
cp -r "$repo/web/dist" "$stage/web"
# Its own copy of node: the service must not depend on nvm, on the user's PATH or on apt's node.
cp "$(command -v node)" "$stage/bin/node"
cp "$repo/deploy/setup.sh" "$repo/deploy/get.sh" "$repo/deploy/update.sh" "$repo/deploy/swebpanel.service" "$repo/deploy/swebpanel-update.service" "$repo/deploy/swebpanel-update.timer" "$repo/deploy/pam-swebpanel" "$repo/README.md" "$stage/"
# The version the updater compares with the latest release.
node -p "require('$repo/server/package.json').version" > "$stage/VERSION"
# Nothing of the build machine's state goes into the package.
find "$stage" \( -name '.env' -o -name '.env.*' -o -name '*.db' -o -name '*.tsbuildinfo' \) -print -delete

if [[ $pack == true ]]; then
	version=$(node -p "require('$repo/server/package.json').version")
	mkdir -p "$out"
	archive="$out/swebpanel-linux-x64.tar.gz"
	say "Пакую $archive (версія $version)"
	tar --create --gzip --file "$archive" --owner=0 --group=0 -C "$(dirname "$stage")" swebpanel
	(cd "$out" && sha256sum "$(basename "$archive")" > "$(basename "$archive").sha256")
	ls -lh "$archive"
fi
