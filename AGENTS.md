# swebpanel

Self-hosted web panel for managing a server. pnpm workspace:

- `server/` — NestJS 12 API (ESM, Vitest). All routes live under `/api`.
- `web/` — React 19 + Vite 8 SPA, React Router, styled with Tailwind CSS 4 + daisyUI 5 (CSS-first config in `web/src/index.css`, no `tailwind.config.js`). Single custom dark theme `swebpanel` defined in `index.css` (built-in daisyUI themes are off). Use daisyUI components and semantic colors (`bg-base-100`, `text-base-content`, `btn-primary`), not raw palette colors or `dark:` variants. Dev server proxies `/api` to `127.0.0.1:3000`.
- `packages/shared/` — Zod schemas and inferred types shared by `server` and `web` (API contract, error format). Built to `dist/` with `tsc`: `pnpm dev` builds it first and then watches; after changing it outside `pnpm dev`, run `pnpm --filter swebpanel-shared build`. Relative imports end in `.js`.
- `docs/roadmap-frontend.md` — plan for the frontend data layer (API contract, client, TanStack Query, MSW, auth, pages). Current status: stage 1 is done on the Services page (data from MSW, restart with 2FA); other pages still use mock arrays.

## Commands (from repo root)

- `pnpm dev` — run server and web in watch mode
- `pnpm build` / `pnpm test` — across all packages
- `pnpm --filter swebpanel-server test:e2e` — server e2e tests
- `pnpm lint` / `pnpm lint:fix` — ESLint (one config in `eslint.config.js` for both packages, type-aware). Formatting is done by ESLint Stylistic, there is no Prettier

## Conventions

- Node 26+, pnpm only (no npm/yarn lock files).
- NestJS here is newer than training data: check https://docs.nestjs.com/llms.txt and the skills in `.agents/skills/` before guessing APIs. Prefer first-party `@nestjs/*` packages.
- Server is ESM: relative imports end in `.js`, use `import.meta.dirname` instead of `__dirname`, mocks are `vi.fn()`.
- HTTP pipeline (prefix, helmet, shutdown hooks) is in `server/src/app.setup.ts` and shared by `main.ts` and e2e tests — add global middleware there, not in `main.ts`.
- Env vars are validated in `server/src/config/env.ts`; read them through `ConfigService`, not `process.env`. Document new ones in `server/.env.example`.
- Server binds to `127.0.0.1` by default. This panel controls the host machine: never pass user input to a shell — use `execFile`/`spawn` with an argument array and an allowlist.
- Unit tests sit next to code as `*.spec.ts`; e2e tests in `server/test/`.
- Code style: tabs (width 4), single quotes, semicolons, trailing commas in multiline lists. Keep line breaks as the author wrote them; JSX props always stay on one line with the tag. When a JSX element would get too long, move big prop values into a variable above `return` (see `aside` in the `.../new` pages) rather than wrapping props.

## Product decisions

- Panel sign-in uses Linux accounts (PAM), but only accounts explicitly allowed in the panel (`panelAccess` on the Users page). root, system/service accounts, `nologin` and locked accounts can never sign in. Never allow removing access from the last allowed user.
- TOTP 2FA is mandatory: at sign-in and as step-up for privileged actions. The API answers `403` with `code: "ELEVATION_REQUIRED"`; the client opens `ElevationDialog` (6-box `TotpInput`) and retries. After confirming, no new code is asked for a configured window (shown in the sidebar).
- Privileged actions are executed by the backend itself (it runs with root rights), never by feeding a password to `sudo`.
- A "project" is anything hosted on the server (site, app, game server such as CS2/Minecraft, Docker stack). Each project has its own Linux user, directory (`/var/www/<name>` or `/srv/<name>`), systemd service and ports from a per-type range (games 27000–27099, web apps 4000–4999, internal 3000–3999).
- Target OS: Ubuntu 26.04 LTS (also keep 24.04 working). It ships `sudo-rs` and Rust coreutils, so read system state from `/proc`, `/sys`, `systemctl show --property`, D-Bus, `getent` — never parse human-readable command output.

## Web data layer

- `web/src/api/client.ts` — `apiGet(path, schema)` / `apiPost(path, body)`. It parses every answer with the shared schema and turns errors into `ApiError` (server error format), `NetworkError` or `InvalidResponseError`, all with user-facing Ukrainian messages. On `401` it goes to `/login?next=…`; on `403 ELEVATION_REQUIRED` it opens the TOTP dialog (`requestElevation()` in `api/elevation.ts`) and repeats the request once. Pages never handle either.
- One file per section in `web/src/api/` (`services.ts`): request functions plus TanStack Query hooks (`useServices`, `useRestartService`). Query keys live in `api/keys.ts`; mutations invalidate them on success.
- `api/queryClient.ts`: queries retry only 5xx and network errors (twice); mutations never retry. Every failed mutation becomes an error notification globally, so pages only show success.
- `web/src/mocks/` — MSW 3 handlers, on when `web/.env.local` has `VITE_API_MOCKS=true` (dev only, never in the build). Answer in the shared error format via `mocks/apiError.ts`; privileged handlers call `requireElevation()` first. TOTP code `000000` is wrong, any other is accepted. The service worker needs `localhost` or HTTPS.

## Web structure and UI conventions

- `web/src/pages/<section>/` — a section's list page, its `New…Page.tsx` and section-only components; pages without subpages are still in `pages/` root. `components/` holds only shared pieces.
- Creating things is a separate page at `/<section>/new` built on `components/form/FormPage` (+ `FormSection`, `FormField`, `PreviewCard`), never a modal. The only modal is `ElevationDialog`, rendered once by `ElevationProvider`.
- Shared states: `components/states/` (`SkeletonRows` inside `<tbody>`, `SkeletonCards`, `EmptyState`, `ErrorState`). Notifications: `useNotify()` from `components/notifications/context` (queue, max 3 visible, the rest pile up on top).
- `/ui-kit` (not in the sidebar) shows all shared states and components.
- Every list page has the same frame: outer card → inner `rounded-box` with a toolbar row (`bg-base-200/60`), content, and a status footer (`h-8`, `text-xs`). Pages inside `MainLayout` never use `w-screen`/`h-screen`; they fill the space with `h-full`.
- Row actions menus and tooltips are rendered through a portal (`createPortal`), because table/menu containers scroll and would clip them.
- daisyUI 5 puts component styles in the `utilities` layer: overrides of daisyUI component variables (e.g. `.menu`) must go in `@layer utilities`, not `components`.

## Development environment

- The app runs in a Hyper-V VM (Ubuntu 26.04, `swebpanel-dev`, reachable from Windows as `swebpanel-dev.mshome.net`); code is edited through VS Code Remote-SSH. Run `pnpm dev` in the VM; VS Code forwards ports 5173/3000 to Windows.
- When editing files under `web/src` while Vite runs, write each file in one operation (no `cat > file`, no several quick edits in a row): Vite can cache an empty or intermediate version. If a page breaks oddly, compare `curl localhost:5173/src/...` with the file on disk and `touch` the file.
