Self-hosted web panel for managing an Ubuntu server (24.04 / 26.04, x86_64).

Install or update in one command (as a user with sudo rights):

```bash
curl -fsSL https://github.com/maxraimer/swebpanel/releases/latest/download/get.sh | sudo bash
```

Add `-s -- --public` after `bash` to open the panel over plain HTTP on every address (a VM or a trusted LAN), `--tools` to also install nginx, certbot, ufw, fail2ban, PostgreSQL and MariaDB. Without `--public` the panel listens on `127.0.0.1:8800`: use an SSH tunnel or nginx with HTTPS.

While the repository is private, pass a token that can read it: `… | sudo GITHUB_TOKEN=<token> bash`.

`swebpanel-linux-x64.tar.gz` holds the server, the web app and its own Node.js; `get.sh` checks it against the `.sha256` file and runs `setup.sh` from it.

An installed panel updates itself: `swebpanel-update.timer` looks for a newer release every night (settings: `/etc/swebpanel/update.env`, a `GITHUB_TOKEN` is needed while the repository is private). Databases: MongoDB (`MONGO_URI`) and extra SQLite folders (`SQLITE_ROOTS`).

The installer runs itself as a systemd unit, so a dropped session (or the panel's own terminal, killed when the panel stops) can't leave an update half done.

The terminal: Ctrl+V pastes, Ctrl+C copies a selection (and still interrupts without one), Ctrl+letter works on a non-Latin keyboard layout. The Copy buttons also work when the panel is opened over plain HTTP.
