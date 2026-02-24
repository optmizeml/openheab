# LAUNCH_READY — Go/No-Go Checklist

Use this checklist before launch. Order matters: schema → LaunchGate tests → smoke → build.

---

## Required environment variables

- **Supabase**
  - `NEXT_PUBLIC_SUPABASE_URL` — project URL
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon key
  - `SUPABASE_SERVICE_ROLE_KEY` — service role (server/cron only)
  - `DATABASE_URL` or `SUPABASE_DB_URL` — Postgres connection string (for `db:verify`; from Supabase Project Settings → Database)
- **App**
  - `APP_URL` or `NEXT_PUBLIC_APP_URL` — public app URL (e.g. `https://app.example.com`). Used by smoke and cron; resolution order: APP_URL → NEXT_PUBLIC_APP_URL → VERCEL_URL → `http://localhost:3000`. See `lib/runtime/base-url.ts`.
- **Cron / internal**
  - `CRON_SECRET` — secret for cron/auth; must match `Authorization: Bearer <CRON_SECRET>`

**V14 Assist Mode (optional)**

- `ASSIST_GLOBAL_KILL_SWITCH` — set to `true` to disable all Assist endpoints (default: unset/false).
- `ENTERPRISE_BOOK_URL` — Calendly/Zoom (or other) booking URL for Enterprise “Book a call” CTA. Can be exposed as `NEXT_PUBLIC_ENTERPRISE_BOOK_URL` for the pricing/enterprise pages.
- `ASSIST_MAX_FPS` — optional; max capture FPS for desktop companion (default 1).
- `ASSIST_DIGEST_MODE` — optional; e.g. `local_redact` (default).

Optional for launch: Stripe, OpenAI, and other integrations per product needs.

---

## Orchestrator (always-on; not Chrome-only)

Jarvis, Routines, Packs, Templates, and the orchestrator all work server-side. The browser extension is optional and only needed for web-native UI actions.

**Cron — global orchestrator**

- **Endpoint:** `GET /api/cron/orchestrator`
- **Auth:** `Authorization: Bearer <CRON_SECRET>`
- **Config:** Set `APP_URL` or `NEXT_PUBLIC_APP_URL` so the app has a single source of truth for base URL. Call the endpoint from your cron (e.g. Vercel Cron, GitHub Actions, or external scheduler).
- **Recommended schedule:** Every 1–5 minutes (e.g. `*/2 * * * *` for every 2 minutes).
- **Response:** `{ ok, orgs_checked, jobs_enqueued, at }` (counts only; no org identifiers). Sanitized and assertNoLeak.

---

## Exact commands (in order)

1. **Schema**
   ```bash
   npm run db:verify
   ```
   - **PASS:** All required tables/columns exist in `public`.
   - **FAIL:** Apply the migration bundle: open Supabase Dashboard → SQL Editor → New query, paste contents of `scripts/db/migrations-v13.sql`, run as a single script. Then re-run `npm run db:verify`.

2. **LaunchGate tests**
   ```bash
   npm run test:launch
   ```
   - Runs shards A, B, C1, C2, D, E: build/invariant (no-cookies-at-import, shard-runner-contract, security-global-sweep, safe-execute-correlation, orchestrator-no-cookies), v13 growth loops, Jarvis, trust (C2), public contracts, Assist + pricing.
   - If `reputation` or `protocol-gravity` fail and are not fixed for launch, move them to `tests/quarantine/` with a note and remove from `test:launch` in `package.json`.

3. **Smoke (local or staging)**
   ```bash
   npm run smoke
   # Uses getBaseUrl(): APP_URL or NEXT_PUBLIC_APP_URL or VERCEL_URL or http://localhost:3000
   # Override: BASE_URL=https://staging.example.com npm run smoke
   ```
   - Server must be running for local. Hits: `/api/internal/health/v11`, `/api/public/packs/featured`, `/api/public/packs/trending?timeframe=week`, `/api/public/templates?page=1`. Validates 200 and `assertNoLeak` on JSON. Logs only host; never tokens.

4. **Build**
   ```bash
   npm run build
   ```
   - Must complete without errors (including no `cookies()` at import).

---

## Go/No-Go checklist

| Step | Command | Required |
|------|---------|----------|
| guard:execution | `npm run guard:execution` | PASS |
| db:verify | `npm run db:verify` | PASS |
| build | `npm run build` | PASS |
| test:core | `npm run test:core` | PASS |
| test:launch | `npm run test:launch` | PASS |
| smoke (unauth) | `npm run smoke` (no SMOKE_TOKEN; set APP_URL or BASE_URL for target) | PASS (with server up) |

**Single command for launch verification:** `npm run ship:check`  
Runs in order (fail-fast): guard:execution → db:verify → build → test:core → test:launch → smoke. Smoke does not require SMOKE_TOKEN (unauth mode).  
- **CI without a running server:** `SKIP_SMOKE=1 npm run ship:check`  
- **Local without a DB:** `SKIP_DB_VERIFY=1 npm run ship:check` (optional)  
- **Full local run:** set `DATABASE_URL`, run dev server, then `npm run ship:check`

**No-Go:** If any step fails, fix or document and do not launch until resolved.

---

## Test sharding and memory

- **test:core** and **test:launch** run via deterministic shards (`tsx scripts/run-vitest-shards.ts`) with limited workers to avoid OOM.
- **Recommendation:** On low-memory machines set `VITEST_MAX_WORKERS=2` (default in shard runner). In CI, `VITEST_MAX_WORKERS=2` is used for launch-gate; you can set `VITEST_MAX_WORKERS=4` if runners have more memory.
- **Shard C2 (trust):** Runs in truly single-process mode (no pool, maxWorkers=1). One automatic retry happens on worker-exit output or exit codes 137/134/143. Heap flags remain optional and are not required in most environments. Run shards individually (e.g. `shard:C1`, `shard:C2`) or use `test:core` (A+E only) for a faster local gate.

---

## Not Chrome-only

This system is **not** Chrome-only. Jarvis is the primary accessible UI. Routines, Packs, Templates, Jarvis, and the orchestrator all work server-side. The browser extension is **optional** and only needed for web-native UI actions (e.g. tab context). Always-on behavior is provided by cron hitting `/api/cron/orchestrator` (see Orchestrator section above).

---

## Non-negotiable (no regressions)

- Do not modify `routeExecutionPlan()`. Execution only through `safeExecute()`.
- No new execution paths. Run `npm run guard:execution` to enforce.
- Guardian / budgets / scopes / drift / clearing / circuit / anomaly / rollout logic unchanged.
- Public endpoints: use `sanitizeResponse` + `assertNoLeak`; never echo inputs; never leak `org_id`, tokens, steps, payload, `subject_hash`, `subject_fingerprint`.
