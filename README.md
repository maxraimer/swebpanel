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

## Scripts

| Command         | What it does               |
| --------------- | -------------------------- |
| `pnpm dev`      | server + web in watch mode |
| `pnpm build`    | build all packages         |
| `pnpm lint`     | ESLint (code + formatting) |
| `pnpm lint:fix` | ESLint with auto-fix       |
| `pnpm test`     | unit tests                 |
