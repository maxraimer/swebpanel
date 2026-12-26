# swebpanel

Self-hosted web panel for managing a server.

| Package   | Stack             |
| --------- | ----------------- |
| `server/` | NestJS 12, Vitest |
| `web/`    | React 19, Vite 8  |
| `packages/shared/` | Zod schemas shared by server and web |

## Requirements

- Node.js 26+ (see `.nvmrc`)
- pnpm (version pinned in `package.json` → `packageManager`; `corepack enable` installs it)

## Development

```bash
pnpm install
cp server/.env.example server/.env
cp web/.env.example web/.env.local
pnpm dev
```

With `VITE_API_MOCKS=true` in `web/.env.local`, the web app answers `/api` requests itself (MSW, see `web/src/mocks/`), so the pages work without a backend. Open the panel on `localhost`: the mock service worker does not run on plain-HTTP hostnames.

Web UI: http://localhost:5173 (requests to `/api` are proxied to the server on `127.0.0.1:3000`).

## Installing on a server

The panel runs as the systemd service `swebpanel`, as root (it manages users, services, the
firewall and files of the whole machine). Ubuntu 24.04 or 26.04, x86_64.

**From a release, one command** (as a user with sudo rights; no Node.js needed):

```bash
curl -fsSL https://github.com/maxraimer/swebpanel/releases/latest/download/get.sh | sudo bash
curl -fsSL https://github.com/maxraimer/swebpanel/releases/latest/download/get.sh | sudo bash -s -- --public --tools
```

While the repository is private, the download needs a token that can read it:
`… | sudo GITHUB_TOKEN=<token> bash`.

**From this repository** (Node.js 26+, pnpm):

```bash
./deploy/install.sh            # as your own user: builds, then asks for the sudo password
./deploy/install.sh --public   # in a VM or a trusted LAN: listen on every address over plain HTTP
./deploy/install.sh --tools    # also apt install nginx, certbot, ufw, fail2ban, PostgreSQL, MariaDB
```

Running either again updates the panel and keeps its settings and data; if the new version does
not start, the previous one comes back. Remove it with `sudo /opt/swebpanel/setup.sh --uninstall`
(`--purge` also deletes the data).

**A release:** set `version` in `server/package.json`, commit, then `git tag v<version> && git push origin v<version>`.
The `Release` workflow lints, tests, builds `swebpanel-linux-x64.tar.gz` (`deploy/package.sh`) and
publishes it with `get.sh`.

| Path | What |
| ---- | ---- |
| `/opt/swebpanel` | program, the built web app and its own copy of `node` |
| `/etc/swebpanel/swebpanel.env` | settings (`HOST`, `PORT`, `COOKIE_SECURE`, …; see `server/.env.example`) |
| `/var/lib/swebpanel` | database: allowed users, 2FA secrets, sessions, settings |
| `/var/backups/swebpanel` | backups |
| `/etc/pam.d/swebpanel` | password check for sign-in (same rules as a console login) |
| `/etc/swebpanel/update.env` | settings of the automatic updates (`AUTO_UPDATE`, `GITHUB_TOKEN`) |

The first account allowed in is the one that ran the script (`--admin <login>` for another):
its Linux password, then a 2FA code set up on first sign-in. By default the panel listens on
`127.0.0.1:8800`: open it through an SSH tunnel (`ssh -L 8800:127.0.0.1:8800 server`) or put nginx
with HTTPS in front of it.

### Automatic updates

`swebpanel-update.timer` checks GitHub for a newer release every night (about 04:30) and installs it
with the same steps as above (checksum, old version restored if the new one doesn't start). Look at
what happened with `journalctl -u swebpanel-update`, check by hand with `sudo /opt/swebpanel/update.sh --check`.
Settings are in `/etc/swebpanel/update.env`:

- `AUTO_UPDATE=false` only looks, never installs; `systemctl disable --now swebpanel-update.timer` stops the checks.
- `GITHUB_TOKEN=…` is needed while the repository is private: a fine-grained token with *Contents: read* on it.

A panel installed before this existed gets the timer with its next manual install or update (`get.sh` or `deploy/install.sh`).
Whoever can publish a release tag in the repository can run code as root on every server that updates itself: keep that access small.

### Databases

PostgreSQL and MariaDB are managed through their local admin access. SQLite files are searched in `/var/www`, `/srv` and the folders in
`SQLITE_ROOTS` (comma-separated, in `/etc/swebpanel/swebpanel.env`). MongoDB needs an admin connection in `MONGO_URI`
(`mongodb://swebpanel:<password>@127.0.0.1:27017/?authSource=admin`, a user with the `root` role); without it the panel only shows that MongoDB is installed. Dumps of a Mongo
database use `mongodump` (`apt install mongodb-database-tools`).
A database that existed before the panel can be linked to a project with the selector in the *Project* column.

## Scripts

| Command         | What it does               |
| --------------- | -------------------------- |
| `pnpm dev`      | server + web in watch mode |
| `pnpm build`    | build all packages         |
| `pnpm lint`     | ESLint (code + formatting) |
| `pnpm lint:fix` | ESLint with auto-fix       |
| `pnpm test`     | unit tests                 |
