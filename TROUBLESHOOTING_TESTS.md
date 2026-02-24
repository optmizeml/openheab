# Troubleshooting Tests - Hanging & Timeouts

## Common Issues

### Issue 1: Tests Hang with No Output

**Symptoms:**
- `npm test` or `npm run dev` hangs
- No output for minutes
- Tests never complete

**Root Causes:**
1. Dev server not running
2. Health check endpoint timing out
3. Database connection hanging
4. Missing timeouts in async operations

**Solutions:**

#### Fix 1: Check Dev Server
```bash
# Check if server is running
curl http://localhost:3000/api/healthz

# If not running, start it
npm run dev
```

#### Fix 2: Add Timeouts
All tests now have:
- Global timeouts for async operations
- Server health check with timeout
- Scenario timeouts (60s per test)
- Watchdog logging every 5s

#### Fix 3: Check Database
```bash
# Verify Supabase connection
# Check .env.local for:
NEXT_PUBLIC_SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
```

---

### Issue 2: "Dev server not available" Error

**Error Message:**
```
Dev server not available after 30000ms. 
Last error: Server not reachable. 
Make sure to run: npm run dev
```

**Fix:**
1. Start dev server in separate terminal:
   ```bash
   npm run dev
   ```

2. Wait for server to be ready (watch for "Ready" message)

3. Verify server is accessible:
   ```bash
   curl http://localhost:3000/api/healthz
   ```

4. Re-run tests:
   ```bash
   npm test tests/certification-suite.test.ts
   ```

---

### Issue 3: Health Check Timeout

**Error Message:**
```
Request to http://localhost:3000/api/healthz timed out after 5000ms
```

**Possible Causes:**
1. Database connection slow
2. Validation taking too long
3. Network issues

**Fixes:**

#### Fix 1: Increase Timeout
Edit `tests/helpers/test-timeouts.ts`:
```typescript
HEALTH_CHECK: 10000, // Increase to 10 seconds
```

#### Fix 2: Check Database
```sql
-- Run in Supabase SQL Editor
SELECT COUNT(*) FROM information_schema.tables 
WHERE table_schema = 'public';
```

#### Fix 3: Skip Validation in Tests
Set environment variable:
```bash
SKIP_VALIDATION=true npm test
```

---

### Issue 4: Test Scenario Timeout

**Error Message:**
```
Test timeout
```

**Fix:**
1. Check watchdog output - it shows which test is running
2. Increase scenario timeout in `test-timeouts.ts`:
   ```typescript
   SCENARIO_TIMEOUT: 120000, // Increase to 2 minutes
   ```

3. Check if specific test is slow:
   - Watchdog prints progress every 5s
   - Look for last logged test name

---

### Issue 5: Playwright Timeout (if using browser tests)

**Error Message:**
```
Timeout 30000ms exceeded
```

**Fix:**
1. Increase Playwright timeout:
   ```typescript
   // In test file
   test.setTimeout(60000) // 60 seconds
   ```

2. Check navigation timeout:
   ```typescript
   page.goto(url, { timeout: 30000 })
   ```

---

## Debugging Steps

### Step 1: Check Server Status
```bash
# Terminal 1: Start server
npm run dev

# Terminal 2: Check health
curl http://localhost:3000/api/healthz | jq '.'
```

### Step 2: Run Tests with Verbose Output
```bash
npm test tests/certification-suite.test.ts -- --reporter=verbose
```

### Step 3: Watch Watchdog Output
The watchdog prints progress every 5 seconds:
```
[Certification Suite] [5s] Starting Test 1: Sales Script Generation
[Certification Suite] [10s] Test 1 completed, validating results...
[Certification Suite] [15s] ✅ Test 1 passed
```

### Step 4: Check Specific Failing Test
Look at watchdog output to see which test is hanging:
- Last logged test name = hanging test
- Time elapsed = how long it's been stuck

---

## Prevention

### Always Use Timeouts
```typescript
// ✅ Good
const result = await Promise.race([
  asyncOperation(),
  new Promise((_, reject) => 
    setTimeout(() => reject(new Error('Timeout')), 60000)
  ),
])

// ❌ Bad
const result = await asyncOperation() // No timeout
```

### Always Check Server First
```typescript
// ✅ Good
beforeAll(async () => {
  await waitForServer()
  await assertServerAvailable()
})

// ❌ Bad
beforeAll(async () => {
  // No server check
})
```

### Use Watchdog for Long Operations
```typescript
// ✅ Good
const watchdog = createWatchdog('My Test')
watchdog.start('Starting operation...')
await longOperation()
watchdog.log('Operation complete')
watchdog.stop()

// ❌ Bad
await longOperation() // No visibility
```

---

## Quick Fixes

### Fix: Tests Hang Immediately
```bash
# 1. Check if server is running
curl http://localhost:3000/api/healthz

# 2. If not, start server
npm run dev

# 3. Wait for "Ready" message

# 4. Re-run tests
npm test
```

### Fix: Specific Test Hangs
1. Check watchdog output for test name
2. Look at test code for missing timeout
3. Add timeout:
   ```typescript
   it('Test name', async () => {
     // Add timeout
   }, 60000) // 60 seconds
   ```

### Fix: Health Check Hangs
1. Check database connection
2. Check Supabase credentials
3. Increase timeout:
   ```typescript
   HEALTH_CHECK: 10000, // 10 seconds
   ```

---

## Environment Variables

Set these to debug:

```bash
# Skip validation (faster startup)
SKIP_VALIDATION=true

# Increase timeouts
TEST_TIMEOUT_MULTIPLIER=2

# Verbose logging
DEBUG=true
```

---

## Still Having Issues?

1. **Check logs**: Look at watchdog output
2. **Check server**: Verify `/api/healthz` responds
3. **Check database**: Verify Supabase connection
4. **Check timeouts**: All async operations should have timeouts
5. **Check network**: Verify localhost:3000 is accessible

---

**Last Updated**: $(date '+%Y-%m-%d')
**Test Timeout Config**: `tests/helpers/test-timeouts.ts`
**Server Check**: `tests/helpers/server-check.ts`
**Watchdog**: `tests/helpers/watchdog.ts`
