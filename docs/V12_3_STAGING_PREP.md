# V12.3 — Staging Prep for Final Launch Sign-Off

Use this checklist before running the chaos surge and sign-off. **Do not print or commit org IDs, tokens, or URLs with paths.**

---

## Phase A — Staging Signals

### 1) Staging base URL and env

- [ ] **NEXT_PUBLIC_APP_URL** — Points to staging (e.g. `https://staging.example.com`). Confirm in staging env.
- [ ] **CRON_SECRET** — Exists in staging and is non-empty (cron jobs).
- [ ] **Service role Supabase key** — Present in staging runtime (server-only; never in client or logs).

### 2) Real staging org

Use an **existing solo org** or create a **fresh solo org** with:

- At least one connected system (billing OR inbox OR support).
- No enterprise flags required.

Record for script runtime only (do **not** print in logs or docs):

- **orgId** — Internal use only; pass via env (e.g. `STAGING_ORG_ID`) or `--orgId` to scripts; never display.
- Connector readiness — Note which systems are connected (for interpreting surge results).

### 3) Chaos surge run

```bash
npx tsx scripts/v12_3-chaos-surge.ts --baseUrl=<STAGING> --runs=2000
```

Optional: `--orgId=<id>` (or set `STAGING_ORG_ID`), `--token=<auth>` for authenticated command API, `--runs=2000` (default).

Report is written to `artifacts/v12_3-chaos-report.json` (no org IDs, no tokens, no URLs with paths).

---

## Verification

- Run `verifyChaosSurgeV12_3()` (or equivalent) against the generated report.
- Ensure health endpoint and public proof page checks pass per sign-off doc.
