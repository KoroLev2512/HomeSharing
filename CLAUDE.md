# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project

HomeSharing is a rental-platform prototype for a thesis. It integrates ESIA (Gosuslugi, mocked), Rosreestr ownership verification, and IoT digital keys. It is a single Next.js 16 App Router monolith with event-driven pieces. The UI and much of the code commentary are in Russian. Thesis section references (`§3.1`, `§4.2`, …) appear in code and docs. See `README.md` for the feature/route list and `ARCHITECTURE.md` / `docs/CODEX_PROJECT_NOTES.md` for deeper maps.

## Commands

```bash
npm run dev          # next dev --turbopack (http://localhost:3000)
npm run build        # next build --turbopack
npm run lint         # eslint . (config currently only sets ignores)
npm run typecheck    # tsc --noEmit
npm test             # alias for typecheck — there is no unit-test runner
npm run doctor       # react-doctor static checks (doctor:ci fails on errors)
```

- The husky `pre-push` hook runs `lint`, `build`, then `test`. A push fails if any of them fail.
- `scripts/test_stage*_*.ts` are standalone verification scripts that use `node:assert`, with no npm script. Run one with a TS runner that resolves the `@/*` path alias, e.g. `npx tsx scripts/test_stage1_contract.ts`.
- k6 load tests are in `scripts/k6/`. `scripts/seed-listings.mjs` and `scripts/make-admin.mjs` are data utilities.
- `docker-compose.yml` brings up postgres, redis, rabbitmq, prometheus, grafana, and the app.

## Environment

Copy `.env.example` to `.env.local`. Required: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`. Env reads are centralized in `src/shared/configs/publicEnv.ts` and `serverEnv.ts`. OAuth providers (Google/GitHub) turn on only when both their id and secret are set. `ESIA_MOCK_ENABLED=true` turns on the mock ESIA login. `REDIS_URL` and `RABBITMQ_URL` are optional. `ioredis`/`amqplib` are optional deps, listed in `serverExternalPackages`, and the code must work without them.

## Architecture

**Data layer — Supabase, not Prisma.** Runtime data access goes through the Supabase JS client (`src/shared/utils/supabase/{client,server,service}.ts`). Server code mostly uses `getServiceClient()` (service role). `prisma/` is legacy and not on the runtime path. Schema changes are hand-written SQL files in `sql/` (and `scripts/migrations/`, `scripts/sql/`) that are applied manually in the Supabase SQL Editor. There is no migration runner.

**`src/shared/lib` naming convention (important):**
- `*Repo.ts` — server-only. Talks to Supabase, maps snake_case rows to camelCase domain types (`src/shared/types/*`). API routes call these.
- `*Service.ts` — mostly **client-side** `fetch('/api/...')` wrappers that React components use, not server services. Exceptions: `accessControlService.ts` hits the DB directly, and `stayManagementService.ts` does neither.
- Several repos/services (`contractsRepo`, `accessControlService`, `rentalEventLog`, `mockEsiaStore`) keep an **in-memory fallback on `globalThis`** (`__contractsStore`, etc.) that they use when a Supabase table is missing or a query fails. Data can therefore look persisted in dev when it isn't. The stage test scripts depend on this store.

**API routes** (`src/app/api/**/route.ts`) follow one pattern: `const session = await loadSession()` (from `src/shared/lib/sessionGuards.ts`, which returns `{ userId, isHost, isAdmin, email }` or null). They return 401/403 via `NextResponse.json({ error })`, validate the body, call a Repo, and wrap the call in try/catch with `console.error('[METHOD /api/path]', e)`. Areas: `api/host/*` requires `isHost`, `api/admin/*` requires `isAdmin`. `api/mock-esia/*` implements the fake OIDC provider.

**Auth.** next-auth v4 with JWT sessions. Config is in `src/shared/lib/auth.ts`, the session type is extended in `src/shared/types/next-auth.d.ts`, and the ESIA provider is in `src/shared/lib/esiaProvider.ts`. Credentials login checks the `User` table with bcrypt.

**Request middleware** is `src/proxy.ts` (Next 16 renamed `middleware` to `proxy`). It handles the X-Request-ID, an in-memory rate limit, security headers, and redirects to `/login` for protected prefixes (`/host`, `/admin`, `/settings`, `/bookings`, …).

**Domain flow.** Listing → invitation → contract (draft/send/OTP sign/activate/terminate) → check-in (arrival, inspection) → stay → checkout. Booking has an extended rental-process status machine (`initiated → ownership_pending → … → active → completed`). Key state transitions are written to the `rental_event_log` audit table (`src/shared/lib/rentalEventLog.ts`). They can also go to the outbox table (`src/shared/lib/events/publisher.ts`), which is forwarded to RabbitMQ. Rosreestr verification normalizes cadastral numbers and maps results to 5 statuses: verified / not_verified / inconclusive / technical_failure / manual_review_required.

**Frontend layering (FSD-like).** `src/app` holds thin route files. `src/layouts/<Area>/` holds page-level boards/shells (e.g. `HostShell`, `AdminShell`, `*Board.tsx` with matching skeletons). `src/widgets/` holds reusable composite UI. `src/shared/{ui,icons,store,configs,types}` holds primitives. Styling uses SCSS Modules (`*.module.scss`). Zustand is used only for small UI state (`src/shared/store/appStore.ts`). The sidebar/navigation renders only for authenticated sessions.

**Legacy — do not use:** the `Flat` stack (`flatService`, `store/flats`, `widgets/Flat*`, `/api/flats`) is archived. All new work goes through `listings`. See `docs/LEGACY_FLAT_LAYER.md`. Some UI strings still say "LockBox", which is the old product name.
