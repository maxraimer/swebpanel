#!/usr/bin/env bash
# Checks update.sh against a fake GitHub API: newer, same and older release, AUTO_UPDATE=false, an unreachable API.
# Run: deploy/update.test.sh   (needs python3 and curl; installs nothing)
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
work=$(mktemp -d)
trap 'kill $server 2>/dev/null || true; rm -rf "$work"' EXIT

mkdir -p "$work/prefix" "$work/api/repos/maxraimer/swebpanel/releases"
# get.sh stand-in: records which version update.sh asked for.
cat > "$work/prefix/get.sh" <<GET
#!/usr/bin/env bash
echo "\$SWEBPANEL_VERSION" > "$work/installed"
GET
chmod +x "$work/prefix/get.sh"

port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1",0)); print(s.getsockname()[1])')
(cd "$work/api" && exec python3 -m http.server "$port" --bind 127.0.0.1 >/dev/null 2>&1) &
server=$!
for _ in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:$port/" && break; sleep 0.1; done

run() { # installed latest [update.sh argument] [env…]
	echo "$1" > "$work/prefix/VERSION"
	echo "{\"tag_name\": \"v$2\"}" > "$work/api/repos/maxraimer/swebpanel/releases/latest"
	rm -f "$work/installed"
	env SWEBPANEL_PREFIX="$work/prefix" SWEBPANEL_UPDATE_ENV="$work/update.env" SWEBPANEL_API="${API:-http://127.0.0.1:$port}" bash "$here/update.sh" ${3:+"$3"} 2>&1
}
fail() { echo "FAIL: $*" >&2; exit 1; }

run 0.1.0 0.2.0 >/dev/null; [[ $(cat "$work/installed") == v0.2.0 ]] || fail "newer release is not installed"
run 0.2.0 0.2.0 >/dev/null; [[ ! -e $work/installed ]] || fail "same version must not install"
run 0.10.0 0.9.0 >/dev/null; [[ ! -e $work/installed ]] || fail "downgrade must not install"
run 0.9.0 0.10.0 >/dev/null; [[ $(cat "$work/installed") == v0.10.0 ]] || fail "0.10.0 must sort above 0.9.0"
run 0.1.0 0.2.0 --check | grep -q "0.1.0 → 0.2.0" || fail "--check must report the new version"
[[ ! -e $work/installed ]] || fail "--check must not install"
echo 'AUTO_UPDATE=false' > "$work/update.env"
run 0.1.0 0.2.0 >/dev/null; [[ ! -e $work/installed ]] || fail "AUTO_UPDATE=false must not install"
rm -f "$work/update.env"
if API=http://127.0.0.1:1 run 0.1.0 0.2.0 >/dev/null; then fail "an unreachable API must fail the run"; fi
echo "update.sh: ok"
