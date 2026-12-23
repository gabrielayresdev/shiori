# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

Shiori is a personal job-application tracker. `docs/PRD.md` (product spec and technical design, written in Portuguese) is the source of truth: read the relevant PRD section before implementing a feature. Done so far: RF01 (auth), RF09 (LLM settings, Gemini only), RF02–RF04 (job import by link or pasted text, LinkedIn, Glassdoor and generic fetchers, the "Enviar ao Shiori" bookmarklet in Settings for sites that block server fetches, save; plan and decisions in `docs/job-import.md`), RF05 (applications table with server-side filters and a free-text search, `q`), RF08 (`stale`/`expired` flags, `applications/stale.ts`) and RF06–RF07 (expandable row with details and timeline, status changes through `transition()`; plan and decisions in `docs/applications-detail.md`), RF10 (activity chart on the home page, `activity/`; plan and decisions in `docs/activity-chart.md`), RF11 (todo list on the home page, `todos/`; plan and decisions in `docs/todos.md`), RF12 (recruiter contacts per application: extracted by the LLM, editable in the import review form and in the expanded row, `applications/contacts.*`; decisions in `docs/contacts.md`), RF14 (application experiments, A/B tests with a funnel per variant, `experiments/`; plan and decisions in `docs/experiments.md`), RF15 (delete an application, `DELETE /applications/:id`, cascades to its events, contacts and assignments), RF16 (todos marked done count in the activity chart, by `todos.done_at`; removing a done todo hides it), RF17 (MCP server at `/api/mcp` with personal keys, tools `list_saved_jobs` and `save_job`, `mcp/`; plan and decisions in `docs/mcp-server.md`), and RF18 (step dates: `events.due_date`/`due_time` set in a status change or edited later, an editable job deadline, and the list's deadline column and 7-day filter by the shown deadline; plan and decisions in `docs/step-dates.md`). Infrastructure: CI/CD (GitHub Actions CI on `develop`/`main`, automatic deploy to the VPS on every push to `main`, Dependabot; plan, VPS setup and rollback in `docs/ci-cd.md`).

## Commands

Node 24 (`.nvmrc`), npm in both apps. Copy each `*.example` env file to its real name first (`db/.env.db`, `api/.env.api`, `web/.env.local`).

- Dev database (Postgres 17, its own folder, not inside an app): `docker compose -f db/compose.yml up -d`
- API (port 3001): `cd api && npm run start:dev`. Migrations: `npm run db:migrate` (dev) / `npm run db:deploy` (prod). Client: `npm run db:generate` (also runs on `postinstall`; output in `api/src/generated/`, gitignored).
- Web (port 3000): `cd web && npm run dev`
- Lint/build: `npm run lint`, `npm run build` in each app, or `.githooks/checks.sh web api`.
- Reset a password (reads it from stdin, revokes the user's sessions and MCP keys): `cd api && npm run reset-password -- <email>`; in a container, `docker compose exec api node dist/scripts/reset-password.js <email>`.
- Production (root `compose.yml`): create `.env.caddy`, `.env.web`, `.env.api`, `.env.db` from the root `*.example` files on the VPS (they never go to GitHub). The `migrate` service runs `prisma migrate deploy` before `api` starts. Deploys are automatic: every push to `main` runs CI, then `.github/workflows/deploy.yml` SSHes into the VPS with the tested commit's sha, where the forced command `deploy/deploy.sh` checks out exactly that commit (only commits on `origin/main`), then runs `pg_dump` to `backups/`, `docker compose build`, the `migrate` service on its own (if it fails, the old version keeps running), `up -d` and a Caddy reload; the job then polls `/api/health`. Roll back with `deploy/deploy.sh <sha>` on the VPS; restore and one-time VPS setup are in `docs/ci-cd.md` §6–7.
- `api` is ESM (`"type": "module"`): relative imports need the `.js` extension.

The guiding principle is **pragmatic and minimal**: the project must not take time away from actually applying to jobs. Automated tests are explicitly out of scope for the MVP.

## Git flow

**Branches:**
- `main`: deployable. It only receives `--no-ff` merges from `develop` (releases) and from `hotfix/*`.
- `develop`: integration. It only receives `--no-ff` merges from `feature/*` and `fix/*`.
- `feature/<name>` and `fix/<name>`: branch from `develop`.
- `hotfix/<name>`: branch from `main`, then merge into both `main` and `develop`.

**Hooks** (versioned in `.githooks/`; run `git config core.hooksPath .githooks` once after cloning):
- `pre-commit` blocks direct commits on `main`/`develop`. It runs `lint` + `build` for each app (`web`, `api`) with staged changes.
- `pre-merge-commit` and finishing an interrupted merge both run `lint` + `build` for every app.
- `.githooks/checks.sh web api` runs the same checks by hand. Apps without a `package.json` are skipped. An app that has one but lacks a `lint` or `build` script fails.
- Checks run on the working tree, not the index, so stage everything that belongs to the commit.
- Never bypass the hooks with `--no-verify`.

**CI** (`.github/workflows/ci.yml`) runs the same lint + build in GitHub on every push and PR to `develop`/`main`, plus `docker build` of the images and Gitleaks. The hooks still apply locally. Actions are pinned by full SHA, workflows keep `permissions: contents: read`, and never use `pull_request_target`. Dependabot PRs (`dependabot/*`) target `develop` and are merged like a `fix/*`.

**Claude Code hooks** (`.claude/settings.json`, scripts in `.claude/hooks/`, GitHub calls with the issues-only token in `~/.config/shiori/github-issues-token`). They only warn when the token or GitHub is unavailable, and can be rerun by hand (`DRY_RUN=1` to preview):
- `prd-issues.py`, after edits to `docs/PRD.md`:
  - a new feature, meaning a `### RFxx — Título` heading with no issue yet (open or closed), gets a GitHub issue (`RFxx: título`, label `enhancement`, body = the RF section). Write the heading and the body in the same edit, since the issue is created right away;
  - an edit to an existing RF updates its issue body, but only for an open issue that the hook created (marked `<!-- prd-issues:RFxx:hash -->`) and that nobody edited on GitHub since; otherwise it warns. Issues written by hand are never overwritten;
  - any other edit does nothing.
- `done-issues.py`, after a Bash command whose merge into `develop` just landed (read from `develop`'s reflog, so a merge finished with `git commit` after a conflict counts too): the RFs that the merge added to "Done so far" above count as implemented. Their open issues are closed as completed, and the board's "Item closed" workflow moves them to Pronto. So the feature branch must add its RF to "Done so far" (the docs step). Merges you run yourself in a terminal don't trigger it: run `.claude/hooks/done-issues.py` there.

**Before every commit, in this order:**
1. Run `.githooks/checks.sh` for the touched apps and fix everything until it passes.
2. Check the staged diff for leaked credentials: API keys, tokens, passwords, connection strings with a password, private keys, or a real env file. Only `*.example` env files may be committed, and their secret values stay empty. Run both, and inspect every hit:
   ```sh
   git diff --cached --name-only | grep -E '(^|/)\.env' | grep -v '\.example$'
   git diff --cached -U0 | grep -nE 'AIza[0-9A-Za-z_-]{30,}|sk-(ant-)?[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY|postgres(ql)?://[^:/ ]+:[^@ ]+@|(secret|password|api_?key|token)[A-Za-z_]*["'\'']?\s*[:=]\s*["'\''][^"'\'' ]{8,}'
   ```
   The patterns are a net, not proof: also read the diff for values that look like a secret. Placeholders such as `change-me` in example files are fine. A real secret is an `important` finding: unstage it, remove it, and tell the user to rotate it if it was ever committed or pushed.
3. Review the staged diff with the `code-review` skill: `medium` for commits on feature/fix branches, `high` before merging into `main`. Use `max`/`ultra` only if the user asks.
4. Give the user one verdict:
   - **Not ready:** any `important` finding (correctness bug, security issue, leaked credential, broken rule from this file such as status written outside `transition()` or a fetch without SSRF checks). Fix it before committing.
   - **Ready for develop:** no `important` findings. The work can be partial, but it must not break existing flows. The branch can be merged into `develop`.
   - **Ready for main:** everything on `develop` meets the bar for develop, the feature meets its PRD requirement (RF0x) end to end, and the flow was run manually in the app (there are no automated tests).
5. Commit using Conventional Commits, with no `Co-Authored-By` trailer.

Merge into `develop` only on a "ready for develop" verdict. Merge into `main` only on a "ready for main" verdict and with the user's confirmation. Push only when asked.

## Planned layout

- `web/`: Next.js 16 (App Router, `cacheComponents` on), shadcn/ui, TanStack Table, react-hook-form + Zod. Route protection lives in `web/proxy.ts` (Next 16's name for middleware).
- `api/`: NestJS 12 on **Express** (not Fastify; the Better Auth integration needs Express), Prisma 7 with `@prisma/adapter-pg`. One `PrismaClient` instance (`api/src/common/prisma/prisma.client.ts`) is shared by Better Auth and the services; inject it as `PrismaClient`.
- `db/`: dev-only Postgres compose, plus `db/init/` (creates the non-superuser app role on the production database's first start).
- `web` and `api` each have its own `package.json` and Dockerfile. There is no monorepo tooling and no shared package.
- `caddy/`: the `Caddyfile` (HTTPS, routes everything to `web`).
- Deployed with Docker Compose on a VPS (root `compose.yml`): Caddy → `web` → `api` → `postgres`. The Dockerfiles pin a patched Node image literally in every `FROM` (Dependabot skips `FROM ${ARG}`); bump `web` and `api` together (Dependabot groups them). The Prisma generator sets `importFileExtension = "js"` explicitly because the image's deps stage has no `tsconfig.json` to infer it from.

## Architecture rules that span files

**BFF only.** The browser talks only to Next. A catch-all route handler `web/app/api/[...path]/route.ts` proxies to `API_INTERNAL_URL` and must forward `cookie` on the request and `Set-Cookie` on the response (Better Auth sessions depend on it). It caps request bodies at 1 MB before buffering them (it runs for anonymous requests too), answering `413 { code: 'PAYLOAD_TOO_LARGE' }`. It forwards `authorization` only for `/api/mcp` (RF17), never to other routes. Server Components call the Nest API directly over the internal URL, forwarding the cookie from `cookies()`. The Nest API is never exposed publicly, but its global auth guard is still the real protection.

**Auth.** Better Auth lives in Nest (via `@thallesp/nestjs-better-auth`), email + password only, config in `api/src/auth/auth.ts`. It requires the body parser disabled in `main.ts`, a global guard (every route protected except `/auth/*`), and `baseURL`/`trustedOrigins` set to the **public Next domain**, not `http://api:3000`. `basePath` is `/auth` (the BFF strips `/api`); the client uses `basePath: '/api/auth'`. Sign-up is limited to `ALLOWED_SIGNUP_EMAILS` by a `databaseHooks.user.create.before` hook. The BFF must keep forwarding `origin` (Better Auth CSRF check) and only the rightmost `x-forwarded-for` entry (Better Auth's rate limiter needs exactly one IP, otherwise every client shares one bucket). Next uses only `better-auth/react`; `proxy.ts` only checks that the cookie exists, and the `(app)`/`(auth)` layouts call `GET /me` for the session check. Next renders a page in parallel with its layout, so that check does **not** gate a page's own rendering: pages load data only through `apiFetch` (`web/lib/api.ts`), which redirects to `/login` on 401, and the Nest guard is what keeps data private. Besides `/auth/*`, only two routes are outside the session guard (`@AllowAnonymous()`): `GET /health` (no data, just `SELECT 1`, for the deploy check) and `/mcp`: `POST` is authenticated by `McpKeyGuard` (`Authorization: Bearer <key>`, looked up by its SHA-256 in `mcp_keys`; the key is never stored or logged), and the tools act only as that key's user. Changing the password (a Better Auth `hooks.after` on `/change-password` in `auth.ts`) and `reset-password` revoke all the user's MCP keys. `GET`/`DELETE /mcp` answer 405 with no key check, so clients don't go looking for OAuth.

**Nest modules are organized by feature**: `auth/`, `applications/`, `job-sources/`, `extraction/`, `llm-settings/`, `activity/`, `todos/`, `experiments/`, `mcp/`, `health/` (anonymous `GET /health` for the deploy check), `common/` (validated env, errors, exception filter, SSRF and crypto utils).

**Job import is always one path through the LLM.** Fetchers (`job-sources/fetchers/*.fetcher.ts`, one per file) only produce *text* for the LLM. Structured source data (JSON-LD, the LinkedIn criteria, the Gupy API) is put into the prompt as context and never saved directly. Fetchers are registered as an array under the `JOB_FETCHERS` token, and `GenericFetcher` must stay **last** because it accepts any URL. Glassdoor answers server fetches with a Cloudflare challenge: its fetcher only gives the dedup key (`jl`, else the normalized URL), and the text comes from the bookmarklet (`web/lib/bookmarklet.ts`, which hands `url` and `text` to `/import` in the URL fragment; it only fills the form, and extraction waits for a click) or from pasting. Never work around an anti-bot challenge. `POST /extract` never saves anything. Saving happens in `POST /applications` after the user reviews the data.

**LLM extraction uses ports and adapters.** `LlmJobAdapter` adapters (one file per provider: gemini for now, openai and anthropic later) only return raw JSON. `ValidatedJobExtractor` wraps any adapter and handles Zod validation plus up to 2 retries, feeding the Zod errors back into the prompt. `LlmAdapterFactory.forUser(userId)` builds the extractor at runtime from that user's stored settings. The provider and model lists are hard-coded in `api/src/llm-settings/llm-models.ts`; each provider also needs a key check in `key-validators.ts`. Planned with RF13 (PRD §8): this becomes a generic `LlmAdapter.generateJson` port plus a `generateValidated` helper in a new `llm/` module, shared by extraction and resume review; follow the PRD when implementing it and update this paragraph then.

**`JobData` Zod schema is duplicated** in `api/src/extraction/job-data.schema.ts` and in the web app. Change both together.

**Status changes go through `transition()` only.** It validates against the `TRANSITIONS` map, blocks a non-`user` actor from moving an application out of a user-set `rejected`/`offer`, updates `status`, `last_event_at` and `applied_at`, and inserts an `events` row, all in one transaction. Nothing else may write `applications.status` or `last_event_at`. `last_event_at` is `timestamptz(3)` because `transition()` compares it with a JS `Date` (milliseconds) to detect concurrent changes. `PATCH /applications/:id` (only `deadline`, strict schema) and `PATCH /applications/:id/events/:eventId` (only `due_date`/`due_time`, RF18) never write `status` or `last_event_at` and create no event. Variants chosen in a status change (RF14) are written by `assignVariants()` (`experiments/assignments.ts`) inside `transition()`'s transaction, so a bad assignment rolls the status change back. The one exception is creating an application: the row takes the default status `saved`, `create()` writes one API-side `now` to `last_event_at`, `created_at` and the initial event, and that event (no `from`) is written with `insertEvent()` (`applications/events.ts`), which `transition()` also uses.

**`stale` and `expired` are computed at query time** from `STALE_AFTER_DAYS` and `deadline`. They are never stored and never become statuses.

**Dedup** uses `(user_id, source, external_id)`, never the raw URL. When a source has no ID, `external_id` is the normalized URL (`job-sources/normalize-url.ts`: lowercase host without `www.`, path as is, no trailing slash, no scheme, no fragment unless it is a hash route (`#/…`, `#!/…`), only tracking params removed and the rest sorted), computed from the pasted URL, not the final one after redirects. `POST /applications` recomputes `source`/`external_id` from the URL and ignores the client.

## Security requirements

- Run SSRF protection before **any** outbound fetch of a user-supplied URL: resolve DNS, block private, loopback, link-local and metadata ranges, and allow only http/https. Also apply a timeout and a response size limit. `common/safe-fetch.ts` does all of this (the IP check runs in the socket's DNS lookup, so it also covers redirects and rebinding) and is the only allowed path for such fetches.
- LLM API keys are encrypted with AES-256-GCM (IV + auth tag + ciphertext in `api_key_enc`). The master key exists only in the `api` env. The key never goes back to the frontend (only `api_key_last4`) and is never logged, and neither is the whole settings object.
- Env files are per service (`.env.web`, `.env.api`, `.env.db`). `web` never gets DB credentials or the master key.
- Containers run as `node`, `read_only`, with `cap_drop: [ALL]`. Never mount `docker.sock`. Pin a patched Node base image (see PRD §13 for the Brotli CVE that affects the generic fetcher).

## Code conventions

- Zod at every boundary: LLM output, request bodies, and env vars (validated at startup; the app refuses to boot if one is missing).
- Thin controllers with logic in services. Typed domain errors (`ExtractionFailedError`, `SourceBlockedError`, `InvalidTransitionError`, …) are mapped to HTTP by one exception filter. See the `/extract` error table in PRD §6 for the status codes and `reason` values the frontend relies on.
- Only add abstractions where there is more than one real implementation (LLM adapters, fetchers). Avoid a repository layer over the ORM, CQRS, event sourcing, DDD aggregates, `IFooService` interfaces, and a generic `LlmService`.
- TypeScript `strict: true`, ESLint + Prettier.
- **UI follows the design system** in `docs/design-system.md` (source PDF in `docs/design/`). Use the tokens in `web/app/globals.css` (`bg-sunken`, `text-shu-text`, `bg-status-*`, …) and the `t-*`/`num` utilities, never raw Tailwind palette colors (`amber-500`…). Status is shown with `StatusPill`/`FlagPill`; the `Ribbon` marks only the active nav item and the open row.
- **Language:** code, DB names and enum values, comments, logs, internal errors, commits and branch names are in **English**. Everything the user sees on the site is in **Portuguese**. The backend returns error *codes* (e.g. `reason: 'blocked'`) and never user-facing text, except `events.note`, which is written in Portuguese. Enum values are translated in label maps in `web/lib/labels.ts`, with no i18n library.
- Commits follow Conventional Commits (`feat: add linkedin fetcher`).

## Decided

- ORM: **Prisma**. The auth models in `api/prisma/schema.prisma` came from the Better Auth CLI; regenerate them with it if auth plugins change.
- **Multi-user** with sign-up restricted by an email allowlist (no email verification, no email sending in the MVP).
