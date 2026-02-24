# Next Steps Checklist

## ✅ Completed

- [x] Production-grade hardening (all 7 phases)
- [x] Migration files created (5 migrations)
- [x] Test debugging improvements
- [x] Documentation complete

---

## 🔄 Immediate Next Steps

### 1. Verify Migrations Applied

**Check if migrations were actually run:**

```bash
# Option A: Check health endpoint (requires dev server)
curl http://localhost:3000/api/healthz | jq '.validation.db'

# Option B: Check Supabase Dashboard
# Go to: Supabase Dashboard → SQL Editor
# Run verification query from MIGRATIONS_TO_RUN.md
```

**Expected**: All tables should show `missing: 0`

**If migrations not applied:**
- Follow `MIGRATIONS_TO_RUN.md` to apply manually
- Or use Supabase Dashboard → SQL Editor

---

### 2. Start Dev Server & Verify

```bash
# Start server
npm run dev

# Wait for "Ready" message, then verify:
curl http://localhost:3000/api/healthz | jq '.'
```

**Check**:
- Status should be `"ok"`
- All validation checks should pass
- Visit `/dev/perf` to see validation status

---

### 3. Test Dev Panels

**Visit these URLs** (with dev server running):

1. **Performance Panel**: `http://localhost:3000/dev/perf`
   - Should show validation status
   - Check for any warnings/errors

2. **Connector Certification**: `http://localhost:3000/dev/connectors`
   - Should list available connectors
   - Can test connectors if configured

3. **Incident Dashboard**: `http://localhost:3000/dev/incidents`
   - Should show incident tracking
   - Will be empty initially

---

### 4. Run Certification Suite

```bash
# Make sure dev server is running first!
npm run dev

# In another terminal, run tests:
npm test tests/certification-suite.test.ts
```

**What to expect**:
- Watchdog will print progress every 5s
- Tests will check server before starting
- Clear errors if server unavailable
- Timeout after 60s per test if hanging

**If tests fail**:
- Check `TROUBLESHOOTING_TESTS.md`
- Verify server is running
- Check watchdog output for which test is hanging

---

### 5. Verify Production Features

**Test these features:**

1. **Health Check**:
   ```bash
   curl http://localhost:3000/api/healthz
   ```

2. **Watchdog** (if cron is set up):
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" \
     http://localhost:3000/api/cron/watchdog
   ```

3. **Proof Bundle Enforcement**:
   - Try executing an action
   - Verify proof bundle is created
   - Check `proof_bundles` table in Supabase

---

## 📋 Production Readiness

### Before Going Live

- [ ] **Migrations Applied**: All 5 migrations run successfully
- [ ] **Health Check Passes**: `/api/healthz` returns `"ok"`
- [ ] **Tests Pass**: Certification suite >90% pass rate
- [ ] **Dev Panels Work**: All 3 dev panels accessible
- [ ] **Environment Variables**: All required vars set
- [ ] **Database Tables**: All tables exist (verify in Supabase)
- [ ] **RLS Policies**: All policies active (verify in Supabase)

### Setup Monitoring

- [ ] **Cron Job**: Set up watchdog cron (every 5 minutes)
  ```bash
  */5 * * * * curl -H "Authorization: Bearer $CRON_SECRET" \
    http://localhost:3000/api/cron/watchdog
  ```

- [ ] **Health Monitoring**: Set up health check monitoring
  ```bash
  ./scripts/monitor-health.sh
  ```

- [ ] **Weekly Reports**: Schedule weekly report generation
  ```bash
  ./scripts/generate-weekly-report.sh
  ```

---

## 🐛 If Something Doesn't Work

### Migrations Not Applied

**Symptoms**: Health check shows missing tables

**Fix**:
1. Open `MIGRATIONS_TO_RUN.md`
2. Copy SQL for each migration
3. Paste into Supabase Dashboard → SQL Editor
4. Run each migration in order
5. Verify with health check

### Tests Hang

**Symptoms**: Tests run but never complete

**Fix**:
1. Check watchdog output - shows which test is hanging
2. Verify dev server is running: `curl http://localhost:3000/api/healthz`
3. Check `TROUBLESHOOTING_TESTS.md` for specific issue
4. Increase timeout if needed (in `test-timeouts.ts`)

### Health Check Fails

**Symptoms**: `/api/healthz` returns error or times out

**Fix**:
1. Check database connection (Supabase credentials)
2. Check environment variables (`.env.local`)
3. Verify migrations were applied
4. Check server logs for errors

---

## 📊 Success Criteria

### Ready for Production When:

- ✅ Health check returns `"ok"` consistently
- ✅ All migrations applied (0 missing tables)
- ✅ Tests pass (>90% pass rate)
- ✅ Dev panels accessible
- ✅ Watchdog runs successfully
- ✅ No critical errors in logs

---

## 🚀 Deployment Steps

Once ready:

1. **Set Environment Variables** (production):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `OPENAI_API_KEY`
   - `CRON_SECRET` (for watchdog)

2. **Run Migrations** (production database):
   - Use `MIGRATIONS_TO_RUN.md`
   - Apply via Supabase Dashboard

3. **Deploy Application**:
   - Deploy to hosting platform
   - Verify health check endpoint

4. **Set Up Monitoring**:
   - Configure cron for watchdog
   - Set up health check alerts
   - Configure incident tracking

5. **Verify Production**:
   - Check `/api/healthz` endpoint
   - Test dev panels (if accessible)
   - Monitor for errors

---

## 📖 Documentation Reference

- `MIGRATIONS_TO_RUN.md` - Migration SQL
- `TROUBLESHOOTING_TESTS.md` - Test debugging
- `QUICK_START_GUIDE.md` - Quick start
- `PRODUCTION_GRADE_COMPLETE.md` - Full summary
- `NEXT_STEPS_EXECUTION.md` - Detailed execution guide

---

**Current Status**: Ready for verification and testing

**Next Action**: Verify migrations → Start server → Run tests
