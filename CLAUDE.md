# swebpanel

Self-hosted web panel for managing a server. pnpm workspace:

- `server/` — NestJS 12 API (ESM, Vitest). All routes live under `/api`.
- `web/` — React 19 + Vite 8 SPA, styled with Tailwind CSS 4 + daisyUI 5 (CSS-first config in `web/src/index.css`, no `tailwind.config.js`). Single theme: daisyUI `dark`. Use daisyUI components and semantic colors (`bg-base-100`, `text-base-content`, `btn-primary`), not raw palette colors or `dark:` variants. Dev server proxies `/api` to `127.0.0.1:3000`.

## Commands (from repo root)

- `pnpm dev` — run server and web in watch mode
- `pnpm build` / `pnpm test` — across all packages
- `pnpm --filter swebpanel-server test:e2e` — server e2e tests
- `pnpm lint` / `pnpm lint:fix` — ESLint (one config in `eslint.config.js` for both packages, type-aware). Formatting is done by ESLint Stylistic, there is no Prettier

## Conventions

- Node 26+, pnpm only (no npm/yarn lock files).
- NestJS here is newer than training data: check https://docs.nestjs.com/llms.txt and the skills in `.claude/skills/` before guessing APIs. Prefer first-party `@nestjs/*` packages.
- Server is ESM: relative imports end in `.js`, use `import.meta.dirname` instead of `__dirname`, mocks are `vi.fn()`.
- HTTP pipeline (prefix, helmet, shutdown hooks) is in `server/src/app.setup.ts` and shared by `main.ts` and e2e tests — add global middleware there, not in `main.ts`.
- Env vars are validated in `server/src/config/env.ts`; read them through `ConfigService`, not `process.env`. Document new ones in `server/.env.example`.
- Server binds to `127.0.0.1` by default. This panel controls the host machine: never pass user input to a shell — use `execFile`/`spawn` with an argument array and an allowlist.
- Unit tests sit next to code as `*.spec.ts`; e2e tests in `server/test/`.
- Code style: tabs (width 4), single quotes, semicolons, trailing commas in multiline lists. Keep line breaks as the author wrote them; JSX props always stay on one line with the tag.
