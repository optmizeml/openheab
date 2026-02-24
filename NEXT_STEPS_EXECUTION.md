# Next Steps Execution Guide

## Overview

Step-by-step guide to execute the next steps for production-grade ExecuteOS.

---

## Step 1: Run Migrations

### Option A: Using Script (Recommended)

```bash
chmod +x scripts/run-all-migrations.sh
./scripts/run-all-migrations.sh
```

### Option B: Manual via Supabase Dashboard

1. Open Supabase Dashboard → SQL Editor
2. Run each migration in order:
   - `supabase/migrations/026_connector_marketplace.sql`
   - `supabase/migrations/027_proof_compliance.sql`
   - `supabase/migrations/028_proof_enforcement.sql`
   - `supabase/migrations/029_watchdogs.sql`
   - `supabase/migrations/030_failure_budget.sql`

### Verification

```bash
# Check health endpoint
curl http://localhost:3000/api/healthz | jq '.validation.db'
```

Expected: All tables should show `missing: 0`

---

## Step 2: Test Certification Suite

### Run Tests

```bash
chmod +x scripts/run-certification-suite.sh
./scripts/run-certification-suite.sh
```

Or manually:

```bash
npm test tests/certification-suite.test.ts
```

### Expected Results

- **THINK Mode Tests**: 5/5 pass
- **PREPARE Mode Tests**: 5/5 pass
- **EXECUTE Native Tests**: 5/5 pass (may require connectors)
- **EXECUTE Browser Tests**: 2/5 pass (may require setup)
- **Delegated Tests**: 1/3 pass
- **Failure Cases**: 2/5 pass

**Target**: >90% pass rate

### Generate Report

After tests complete, review:
- Test output in terminal
- Check for any failures
- Document failures in `CERTIFICATION_RESULTS.md`

---

## Step 3: Monitor Health

### Continuous Monitoring

```bash
chmod +x scripts/monitor-health.sh
./scripts/monitor-health.sh http://localhost:3000/api/healthz 30
```

### One-Time Check

```bash
curl http://localhost:3000/api/healthz | jq '.'
```

### Check Validation Status

```bash
# Visit in browser
http://localhost:3000/dev/perf
```

---

## Step 4: Monitor Stuck Runs

### Check Stuck Runs

```bash
chmod +x scripts/check-stuck-runs.sh
./scripts/check-stuck-runs.sh
```

### Or Use SQL Queries

Run in Supabase SQL Editor:

```sql
-- Stuck runs
SELECT 
  r.id,
  r.user_id,
  EXTRACT(EPOCH FROM (NOW() - r.updated_at)) / 60 as minutes_stuck
FROM execution_runs r
WHERE r.status = 'running'
  AND r.updated_at < NOW() - INTERVAL '5 minutes';
```

### Watchdog Cron

Ensure watchdog cron is running:

```bash
# Add to your cron schedule (every 5 minutes)
*/5 * * * * curl -H "Authorization: Bearer $CRON_SECRET" http://localhost:3000/api/cron/watchdog
```

---

## Step 5: Monitor Incidents

### Check Incidents Dashboard

```bash
# Visit in browser
http://localhost:3000/dev/incidents
```

### Or Use Script

```bash
chmod +x scripts/check-incidents.sh
./scripts/check-incidents.sh
```

### SQL Queries

```sql
-- Top failing connectors
SELECT 
  connector_id,
  COUNT(*) as errors
FROM connector_incidents
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY connector_id
ORDER BY errors DESC;

-- Tripped circuit breakers
SELECT * FROM circuit_breakers WHERE tripped = true;
```

---

## Step 6: Weekly Review

### Generate Weekly Report

```bash
chmod +x scripts/generate-weekly-report.sh
./scripts/generate-weekly-report.sh
```

### Review Items

1. **Recovery Reports**
   - How many runs were recovered?
   - What steps were retried?
   - What needed user intervention?

2. **Incidents**
   - Top failing connectors
   - Error patterns
   - Circuit breaker trips

3. **Circuit Breakers**
   - Which connectors are tripped?
   - When were they tripped?
   - Need to reset?

4. **Proof Bundles**
   - All external actions have proof?
   - Any incomplete actions?
   - Verification requests?

### Action Items

Based on review:
- Reset circuit breakers if stable
- Investigate failing connectors
- Update failure budgets if needed
- Fix recurring issues

---

## Quick Reference

### Health Check
```bash
curl http://localhost:3000/api/healthz
```

### Dev Panels
- `/dev/perf` - Validation status
- `/dev/connectors` - Connector tests
- `/dev/incidents` - Incident dashboard

### Cron Jobs
- `/api/cron/watchdog` - Every 5 minutes

### SQL Queries
- See `scripts/check-stuck-runs.sh` and `scripts/check-incidents.sh`

---

## Troubleshooting

### Migration Fails

**Error**: Table already exists
**Fix**: Migration may have been partially applied. Check Supabase dashboard and apply remaining parts manually.

### Health Check Fails

**Error**: Missing tables
**Fix**: Run migrations manually via Supabase dashboard.

### Tests Fail

**Error**: Connector not available
**Fix**: Tests may require actual connector setup. Mock connectors for automated tests.

### Watchdog Not Running

**Error**: No recovery reports
**Fix**: Ensure cron job is scheduled and `CRON_SECRET` is set.

---

## Status

✅ **Next Steps Defined**
- Migration scripts ready
- Test scripts ready
- Monitoring scripts ready
- Weekly report script ready

**Ready to execute!**
