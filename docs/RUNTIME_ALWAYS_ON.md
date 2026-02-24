# Always-on runtime

OpenHeab relies on cron jobs to keep routines, operator loops, and trending data up to date.

## Required crons

| Route | Purpose | Recommended schedule |
|-------|---------|----------------------|
| `/api/cron/orchestrator` | Global orchestrator tick | Every 5 min |
| `/api/cron/routine-loop` | Routine execution | Every 2 min |
| `/api/cron/operator-loop` | Operator command processing | Every 1 min |
| `/api/cron/pack-trending` | Pack trending metrics | Every 15 min |
| `/api/cron/template-quality` | Template quality scores | Daily |

## Deployment

- **Vercel**: Use Vercel Cron in `vercel.json` to hit these routes with `Authorization: Bearer <CRON_SECRET>`.
- **cron-job.org / GitHub Actions**: Call `GET https://<APP_URL>/api/cron/orchestrator` (and others) with the same header.

## Required env

- `CRON_SECRET` — Bearer token for cron auth (all cron routes require `Authorization: Bearer <CRON_SECRET>`).
- `APP_URL` or `NEXT_PUBLIC_APP_URL` — Base URL of the app.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — Database (crons use service client, not cookie-based client).

## Contract

- Cron routes must not call `cookies()` or use cookie-based Supabase client at module scope. They use `createServiceClient()` inside the handler.
- Responses are sanitized; no org IDs or secrets in response bodies.
