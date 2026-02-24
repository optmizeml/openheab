# Immediate Next Steps

## Current Status

✅ **Complete**:
- Production-grade hardening (all 7 phases)
- Migration files created (5 migrations)
- Test debugging (timeouts, watchdog)
- Health check fix (never hangs)

⏳ **Pending**:
- Migrations applied (verify)
- Dev server running (start)
- Health check tested (verify)
- Tests run (verify)

---

## Step-by-Step Action Plan

### Step 1: Apply Migrations (If Not Done)

**Check if migrations were applied:**

```bash
# Option A: Check health endpoint (requires server)
curl http://localhost:3000/api/healthz | jq '.checks[] | select(.name=="database")'

# Option B: Check Supabase Dashboard
# Go to: Supabase Dashboard → SQL Editor
# Run: SELECT table_name FROM information_schema.tables 
#      WHERE table_schema = 'public' 
#      AND table_name IN ('connector_proofs', 'proof_bundles', 'recovery_reports', 'connector_incidents', 'circuit_breakers')
```

**If migrations not applied:**
1. Open `MIGRATIONS_TO_RUN.md`
2. Copy SQL for each migration (026-030)
3. Paste into Supabase Dashboard → SQL Editor
4. Run each migration in order

---

### Step 2: Start Dev Server

```bash
# Start server
npm run dev

# Wait for "Ready" message (usually 5-10 seconds)
```

**Expected output:**
```
▲ Next.js 14.x.x
- Local: http://localhost:3000
✓ Ready in X.Xs
```

---

### Step 3: Test Health Check (Fast!)

**Now that health check is fixed, this should be fast:**

```bash
# Test with timing
time curl http://localhost:3000/api/healthz

# Should complete in < 2 seconds!
```

**Expected response:**
```json
{
  "status": "ok" | "degraded" | "fail",
  "duration": 450,
  "checks": [
    {"name": "environment", "status": "ok", "duration": 5},
    {"name": "database", "status": "ok", "duration": 200},
    ...
  ]
}
```

**If it hangs:**
- Check server logs for errors
- Verify Supabase connection
- Check `.env.local` for correct credentials

---

### Step 4: Test Dev Panels

**Visit these URLs** (with server running):

1. **Performance Panel**: `http://localhost:3000/dev/perf`
   - Should show validation status
   - Check for any warnings

2. **Connector Certification**: `http://localhost:3000/dev/connectors`
   - Should list available connectors
   - Can test connectors if configured

3. **Incident Dashboard**: `http://localhost:3000/dev/incidents`
   - Should show incident tracking (empty initially)

---

### Step 5: Run Certification Suite

**With server running, run tests:**

```bash
npm test tests/certification-suite.test.ts
```

**What you'll see:**
```
[Certification Suite] Starting: Waiting for dev server...
[Certification Suite] Server check attempt 1: ✅ Available
[Certification Suite] ✅ Dev server is ready
[Certification Suite] Starting Test 1: Sales Script Generation
[Certification Suite] [5s] Starting Test 1: Sales Script Generation
[Certification Suite] Test 1 completed, validating results...
[Certification Suite] ✅ Test 1 passed
```

**If tests hang:**
- Check watchdog output (shows which test)
- Verify server is still running
- Check `TROUBLESHOOTING_TESTS.md`

---

## Quick Verification Script

**Run this to check everything:**

```bash
./scripts/verify-setup.sh
```

**Or full verification:**

```bash
./scripts/run-verification.sh
```

---

## Success Criteria

✅ **Ready when:**
- Health check responds in < 2 seconds
- Health check status is "ok" or "degraded" (not "fail")
- Dev panels load without errors
- Tests run and show progress (watchdog working)
- No hanging/timeouts

---

## If Something Fails

### Health Check Hangs
- ✅ **Fixed!** Should never hang now
- If still hangs: Check server logs, verify DB connection

### Tests Hang
- ✅ **Fixed!** Watchdog shows progress every 5s
- Check watchdog output for which test is stuck
- Verify server is running

### Migrations Missing
- Apply via Supabase Dashboard (see `MIGRATIONS_TO_RUN.md`)
- Verify with health check

### Server Won't Start
- Check `.env.local` for required vars
- Check port 3000 is available
- Review server logs for errors

---

## Priority Order

1. **Start dev server** → `npm run dev`
2. **Test health check** → `time curl http://localhost:3000/api/healthz`
3. **Verify migrations** → Check health check response or Supabase
4. **Test dev panels** → Visit URLs
5. **Run tests** → `npm test tests/certification-suite.test.ts`

---

**Current Status**: All fixes complete, ready to verify!

**Next Action**: Start dev server and test health check
