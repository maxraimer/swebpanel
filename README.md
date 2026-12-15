# swebpanel

Self-hosted web panel for managing a server.

| Package   | Stack             |
| --------- | ----------------- |
| `server/` | NestJS 12, Vitest |
| `web/`    | React 19, Vite 8  |

## Requirements

- Node.js 26+ (see `.nvmrc`)
- pnpm (version pinned in `package.json` → `packageManager`; `corepack enable` installs it)

## Development

```bash
pnpm install
cp server/.env.example server/.env
pnpm dev
```

Web UI: http://localhost:5173 (requests to `/api` are proxied to the server on `127.0.0.1:3000`).

## Scripts

| Command         | What it does               |
| --------------- | -------------------------- |
| `pnpm dev`      | server + web in watch mode |
| `pnpm build`    | build all packages         |
| `pnpm lint`     | ESLint (code + formatting) |
| `pnpm lint:fix` | ESLint with auto-fix       |
| `pnpm test`     | unit tests                 |
