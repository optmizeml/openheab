# Quick Start Guide - Execute Next Steps

## Prerequisites

Before running scripts, ensure:

1. **Supabase CLI** (for migrations):
   ```bash
   npm install -g supabase
   # Or use Supabase Dashboard → SQL Editor
   ```

2. **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CRON_SECRET` (for watchdog)

3. **Dependencies**:
   ```bash
   npm install
   ```

---

## Step-by-Step Execution

### 1. Run Migrations

**Option A: Using Script** (requires Supabase CLI)
```bash
./scripts/run-all-migrations.sh
```

**Option B: Manual via Supabase Dashboard** (recommended)
1. Open Supabase Dashboard → SQL Editor
2. Copy and paste each migration file in order:
   - `supabase/migrations/026_connector_marketplace.sql`
   - `supabase/migrations/027_proof_compliance.sql`
   - `supabase/migrations/028_proof_enforcement.sql`
   - `supabase/migrations/029_watchdogs.sql`
   - `supabase/migrations/030_failure_budget.sql`
3. Run each migration
4. Verify: Check `/api/healthz` endpoint

**Verify Migrations**:
```bash
curl http://localhost:3000/api/healthz | jq '.validation.db'
```

---

### 2. Test Certification Suite

**Run Tests**:
```bash
./scripts/run-certification-suite.sh
```

**Or manually**:
```bash
npm test tests/certification-suite.test.ts
```

**Expected Output**:
- THINK mode tests: 5/5
- PREPARE mode tests: 5/5
- EXECUTE tests: May require connectors
- Target: >90% pass rate

**Note**: Some tests may fail if connectors aren't configured. That's expected.

---

### 3. Monitor Health

**Continuous Monitoring** (runs until Ctrl+C):
```bash
./scripts/monitor-health.sh
```

**One-Time Check**:
```bash
curl http://localhost:3000/api/healthz | jq '.'
```

**Or visit**: `http://localhost:3000/dev/perf`

**Expected**: Status should be `"ok"` with all validations passing.

---

### 4. Check Stuck Runs

**View SQL Queries**:
```bash
./scripts/check-stuck-runs.sh
```

**Or run directly in Supabase SQL Editor**:
```sql
SELECT 
  r.id as run_id,
  r.user_id,
  EXTRACT(EPOCH FROM (NOW() - r.updated_at)) / 60 as minutes_stuck
FROM execution_runs r
WHERE r.status = 'running'
  AND r.updated_at < NOW() - INTERVAL '5 minutes';
```

**Watchdog API** (if cron is set up):
```bash
curl -H "Authorization: Bearer $CRON_SECRET" \
  http://localhost:3000/api/cron/watchdog
```

---

### 5. Check Incidents

**View SQL Queries**:
```bash
./scripts/check-incidents.sh
```

**Or visit**: `http://localhost:3000/dev/incidents`

**Or run SQL directly**:
```sql
SELECT 
  connector_id,
  COUNT(*) as errors
FROM connector_incidents
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY connector_id
ORDER BY errors DESC;
```

---

### 6. Generate Weekly Report

**Generate Template**:
```bash
./scripts/generate-weekly-report.sh
```

**Fill in Data**:
1. Run SQL queries from steps 4 & 5
2. Copy results into the generated report file
3. Review and add action items

**Report Location**: `weekly-report-YYYY-MM-DD.md`

---

## Verification Checklist

After running all steps, verify:

- [ ] Migrations applied (check `/api/healthz`)
- [ ] Tests pass (>90%)
- [ ] Health check shows `"ok"`
- [ ] No stuck runs (or they're being recovered)
- [ ] Incident dashboard accessible
- [ ] Weekly report template generated

---

## Troubleshooting

### Migration Fails

**Error**: "Table already exists"
- **Fix**: Migration partially applied. Check Supabase dashboard and apply remaining parts manually.

**Error**: "Permission denied"
- **Fix**: Ensure `SUPABASE_SERVICE_ROLE_KEY` has proper permissions.

### Tests Fail

**Error**: "Connector not found"
- **Fix**: Expected if connectors aren't configured. Tests will mock connectors.

**Error**: "Cannot find module"
- **Fix**: Run `npm install` first.

### Health Check Fails

**Error**: "Missing tables"
- **Fix**: Run migrations manually via Supabase dashboard.

**Error**: "Connection refused"
- **Fix**: Ensure dev server is running: `npm run dev`

### Watchdog Not Running

**Error**: No recovery reports
- **Fix**: 
  1. Ensure cron job is scheduled
  2. Set `CRON_SECRET` environment variable
  3. Test manually: `curl http://localhost:3000/api/cron/watchdog`

---

## Next Actions

After completing all steps:

1. **Set up cron job** for watchdog (every 5 minutes)
2. **Monitor** health check weekly
3. **Review** incidents dashboard daily
4. **Generate** weekly reports
5. **Reset** circuit breakers when stable

---

## Quick Reference

| Task | Command | URL |
|------|---------|-----|
| Migrations | `./scripts/run-all-migrations.sh` | Supabase Dashboard |
| Tests | `./scripts/run-certification-suite.sh` | - |
| Health | `./scripts/monitor-health.sh` | `/dev/perf` |
| Stuck Runs | `./scripts/check-stuck-runs.sh` | SQL Editor |
| Incidents | `./scripts/check-incidents.sh` | `/dev/incidents` |
| Weekly Report | `./scripts/generate-weekly-report.sh` | - |

---

**Status**: ✅ All scripts ready. Follow steps above to execute.
