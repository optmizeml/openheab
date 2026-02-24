# POST_LAUNCH_CHECKLIST

Use this after deploy to verify production and set up ongoing operations.

---

## Cron schedulers

- **Orchestrator:** `GET /api/cron/orchestrator`  
  - **Auth:** `Authorization: Bearer <CRON_SECRET>`  
  - **Schedule:** Every 1–5 minutes (e.g. `*/2 * * * *`).  
  - **Host:** Use `APP_URL` or `NEXT_PUBLIC_APP_URL` as base (e.g. `https://your-app.vercel.app`).
- Add the job in Vercel Cron, GitHub Actions, or your scheduler; ensure `CRON_SECRET` is set in the app and matches the request.

---

## Smoke endpoints to verify

Run (with server running or against production):

```bash
BASE_URL=https://your-app.vercel.app npm run smoke
```

Or hit manually (no auth):

- `GET /api/internal/health/v11` — 200, JSON
- `GET /api/public/packs/featured` — 200, no forbidden keys
- `GET /api/public/packs/trending?timeframe=week` — 200, no forbidden keys
- `GET /api/public/templates?page=1` — 200, no forbidden keys

Responses must pass `assertNoLeak` (no `org_id`, tokens, steps, payload, subject_hash, subject_fingerprint).

---

## Rollback / kill switches

If you need to disable behavior quickly:

1. **Assist:** Set `ASSIST_GLOBAL_KILL_SWITCH=true` to disable all Assist endpoints.
2. **Cron:** Stop the scheduler job that calls `/api/cron/orchestrator` (or remove `CRON_SECRET` so calls fail).
3. **App:** Revert deploy in Vercel (or your host) to the previous deployment.

Monitor logs and health endpoint; if errors spike, use the switches above before digging into code.

---

## Monitoring endpoints

- **Health:** `GET /api/internal/health/v11` — use for uptime/alerting.
- **Orchestrator:** `GET /api/cron/orchestrator` (with `CRON_SECRET`) — returns `{ ok, orgs_checked, jobs_enqueued, at }`; no org identifiers.

Do not expose internal or cron URLs publicly; use them only from your scheduler and monitoring.
