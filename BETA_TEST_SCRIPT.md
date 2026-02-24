# Beta Test Script
**End-to-end verification of closed beta features**

---

## Prerequisites

1. **Database Migration**: Run `024_closed_beta.sql` in Supabase
2. **Environment Variables**: Set in `.env.local`:
   ```bash
   CLOSED_BETA=true
   CLOSED_BETA_ALLOWLIST=test@example.com,allowed@example.com
   NEXT_PUBLIC_CLOSED_BETA=true
   ```
3. **Restart Server**: `npm run dev`

---

## Test 1: Signup Blocking ✅

### Test Case 1.1: Non-Allowlist Email Blocked

**Steps**:
1. Navigate to `/auth/login`
2. Click "Don't have an account? Sign up"
3. Enter email: `blocked@example.com`
4. Enter password: `test123456`
5. Click "Create Account"

**Expected Result**:
- ❌ Signup fails
- ✅ Error message: "Closed beta access is limited. Please contact us for an invite."
- ✅ No account created

**Verification**:
```sql
-- Check no user created
SELECT * FROM auth.users WHERE email = 'blocked@example.com';
-- Should return 0 rows
```

---

### Test Case 1.2: Allowlist Email Allowed

**Steps**:
1. Navigate to `/auth/login`
2. Click "Don't have an account? Sign up"
3. Enter email: `test@example.com` (in allowlist)
4. Enter password: `test123456`
5. Click "Create Account"

**Expected Result**:
- ✅ Signup succeeds
- ✅ Account created
- ✅ Redirected to app or onboarding

**Verification**:
```sql
-- Check user created
SELECT * FROM auth.users WHERE email = 'test@example.com';
-- Should return 1 row
```

---

### Test Case 1.3: Beta Badge Visible

**Steps**:
1. Log in with allowlist email
2. Navigate to `/app`

**Expected Result**:
- ✅ "Closed beta" badge visible in chat header
- ✅ Badge appears next to "ExecuteOS" title

---

## Test 2: Telemetry Tracking ✅

### Test Case 2.1: Responsibilities Delegated

**Steps**:
1. Log in with test user
2. Create a goal: "Send an email to test@example.com"
3. Wait for goal to be created

**Verification**:
```sql
-- Check telemetry recorded
SELECT 
  anonymized_user_id,
  responsibilities_delegated,
  goal_id,
  run_id
FROM beta_telemetry
WHERE goal_id = '<goal_id_from_response>';
-- Should show responsibilities_delegated = 1 (or total count)
```

---

### Test Case 2.2: Time to First Hesitation

**Steps**:
1. Create a goal that requires approval (e.g., "Send an email")
2. Wait for approval request
3. Note the time from goal creation to approval request

**Verification**:
```sql
-- Check time to hesitation
SELECT 
  time_to_first_hesitation_seconds,
  goal_id
FROM beta_telemetry
WHERE goal_id = '<goal_id>';
-- Should show seconds elapsed
```

---

### Test Case 2.3: STOP ALL Count

**Steps**:
1. Create a goal
2. Wait for execution to start
3. Click "Stop All" button in chat header
4. Wait for confirmation

**Verification**:
```sql
-- Check STOP ALL count
SELECT 
  stop_all_count,
  goal_id
FROM beta_telemetry
WHERE goal_id = '<goal_id>';
-- Should show stop_all_count = 1
```

**Also Check**:
```sql
-- Check beta_interactions logged
SELECT 
  event_kind,
  message
FROM beta_interactions
WHERE goal_id = '<goal_id>'
  AND event_kind = 'execution_paused';
-- Should show pause event
```

---

### Test Case 2.4: Resumed Runs Count

**Steps**:
1. Create a goal that requires approval
2. Wait for approval request
3. Approve the step
4. Wait for execution to resume

**Verification**:
```sql
-- Check resumed runs count
SELECT 
  resumed_runs_count,
  goal_id
FROM beta_telemetry
WHERE goal_id = '<goal_id>';
-- Should show resumed_runs_count = 1
```

---

### Test Case 2.5: Repeated Instructions

**Steps**:
1. Create a goal: "Send an email"
2. Immediately create the same goal again (within 5 minutes)
3. Check response

**Expected Result**:
- ✅ Second request returns existing goal
- ✅ Message: "I'm already working on this..."

**Verification**:
```sql
-- Check repeated instructions count
SELECT 
  repeated_instructions_count,
  goal_id
FROM beta_telemetry
WHERE goal_id = '<goal_id>';
-- Should show repeated_instructions_count = 1
```

---

### Test Case 2.6: Day-2 Return

**Steps**:
1. Create a goal on Day 1
2. Wait 24-48 hours
3. Log in again (or create another goal)

**Verification**:
```sql
-- Check day-2 return
SELECT 
  day_2_return,
  anonymized_user_id
FROM beta_telemetry
WHERE anonymized_user_id = '<anonymized_id>';
-- Should show day_2_return = true (if within 24-48h window)
```

**Note**: This test requires waiting 24+ hours. For immediate testing, manually adjust the time check in `checkDay2Return()` function.

---

### Test Case 2.7: Beta Interactions Logged

**Steps**:
1. Create a goal
2. Let it execute (or pause)

**Verification**:
```sql
-- Check beta interactions logged
SELECT 
  anonymized_user_id,
  event_kind,
  message,
  created_at
FROM beta_interactions
WHERE goal_id = '<goal_id>'
ORDER BY created_at;
-- Should show multiple events logged
```

**Also Check**:
```sql
-- Verify events tagged with beta=true
SELECT 
  kind,
  data_json->>'beta' as beta_tag
FROM execution_events
WHERE goal_id = '<goal_id>'
LIMIT 10;
-- Should show beta_tag = 'true' for all events
```

---

## Test 3: Operator Review Panel ✅

### Test Case 3.1: Panel Access

**Steps**:
1. Navigate to `/dev/operator-review`

**Expected Result**:
- ✅ Page loads without errors
- ✅ Shows summary cards
- ✅ Shows runs list

---

### Test Case 3.2: Summary Cards

**Steps**:
1. Create a few goals (some successful, some failed, some blocked)
2. Navigate to `/dev/operator-review`

**Expected Result**:
- ✅ "Total Runs" card shows correct count
- ✅ "Failures" card shows failed runs
- ✅ "Partial" card shows partial outcomes
- ✅ "Blocked" card shows blocked runs

**Verification**:
```sql
-- Count runs manually
SELECT 
  COUNT(*) as total,
  COUNT(*) FILTER (WHERE outcome_status = 'failed') as failures,
  COUNT(*) FILTER (WHERE outcome_status = 'partial') as partial,
  COUNT(*) FILTER (WHERE outcome_status = 'blocked' OR status = 'paused') as blocked
FROM goals
WHERE created_at >= NOW() - INTERVAL '24 hours';
-- Compare with panel counts
```

---

### Test Case 3.3: Issues Section

**Steps**:
1. Create a goal that fails
2. Create a goal that gets blocked
3. Navigate to `/dev/operator-review`

**Expected Result**:
- ✅ Issues section shows failures
- ✅ Issues section shows blocked runs
- ✅ Each issue shows:
  - Intent text
  - Status badge
  - Outcome notes (if any)
  - Error message (if failed)
  - Timestamp
  - "View" button

---

### Test Case 3.4: All Runs List

**Steps**:
1. Navigate to `/dev/operator-review`

**Expected Result**:
- ✅ Shows all runs from last 24h
- ✅ Each run shows:
  - Status icon
  - Intent text
  - Status badge
  - Timestamp
  - "View" link

---

### Test Case 3.5: Link to Chat Thread

**Steps**:
1. Navigate to `/dev/operator-review`
2. Click "View" button on any run

**Expected Result**:
- ✅ Opens `/app?goal=<goal_id>`
- ✅ Chat interface loads
- ✅ Shows goal's thread
- ✅ Shows execution timeline

---

## Test 4: Outcome Verification ✅

### Test Case 4.1: Success Outcome

**Steps**:
1. Create a simple goal that completes successfully
2. Wait for completion

**Verification**:
```sql
-- Check outcome status
SELECT 
  outcome_status,
  outcome_notes,
  outcome_verified_at
FROM goals
WHERE id = '<goal_id>';
-- Should show outcome_status = 'success'
-- Should show outcome_notes = 'All steps completed successfully.'
```

**Also Check Chat**:
- ✅ Should see message: "Done. All steps completed successfully."

---

### Test Case 4.2: Failed Outcome

**Steps**:
1. Create a goal that will fail (e.g., invalid integration)
2. Wait for failure

**Verification**:
```sql
-- Check outcome status
SELECT 
  outcome_status,
  outcome_notes
FROM goals
WHERE id = '<goal_id>';
-- Should show outcome_status = 'failed'
-- Should show outcome_notes explaining failure
```

**Also Check Chat**:
- ✅ Should see clear error message
- ✅ Should explain what went wrong

---

### Test Case 4.3: Blocked Outcome

**Steps**:
1. Create a goal requiring integration (without connecting it)
2. Wait for blocking

**Verification**:
```sql
-- Check outcome status
SELECT 
  outcome_status,
  outcome_notes
FROM goals
WHERE id = '<goal_id>';
-- Should show outcome_status = 'blocked'
-- Should show outcome_notes explaining what's needed
```

**Also Check Chat**:
- ✅ Should see: "I paused because I need [integration] to continue."

---

### Test Case 4.4: Partial Outcome

**Steps**:
1. Create a goal with multiple steps
2. Let some steps complete, some fail

**Verification**:
```sql
-- Check outcome status
SELECT 
  outcome_status,
  outcome_notes
FROM goals
WHERE id = '<goal_id>';
-- Should show outcome_status = 'partial'
-- Should show outcome_notes explaining partial completion
```

**Also Check Chat**:
- ✅ Should see: "Some steps completed, but there were issues."

---

## Test 5: Integration Points ✅

### Test Case 5.1: Event Tagging

**Steps**:
1. Create a goal
2. Let it execute

**Verification**:
```sql
-- Check all events tagged
SELECT 
  kind,
  data_json->>'beta' as beta_tag
FROM execution_events
WHERE run_id = '<run_id>';
-- All events should have beta_tag = 'true' (if CLOSED_BETA=true)
```

---

### Test Case 5.2: Anonymization

**Steps**:
1. Create a goal
2. Check telemetry

**Verification**:
```sql
-- Check user ID anonymized
SELECT 
  anonymized_user_id
FROM beta_telemetry
WHERE goal_id = '<goal_id>';
-- Should be first 8 + last 4 chars of user ID
-- Should NOT be full user ID
```

---

## Quick Test Checklist

Run these in order:

- [ ] **Signup Blocking**: Try non-allowlist email → Should block
- [ ] **Signup Allowed**: Try allowlist email → Should allow
- [ ] **Beta Badge**: Check chat header → Should show badge
- [ ] **Create Goal**: Create a goal → Check telemetry recorded
- [ ] **STOP ALL**: Click STOP ALL → Check count incremented
- [ ] **Approve Step**: Approve a step → Check resumed count incremented
- [ ] **Operator Panel**: Visit `/dev/operator-review` → Should load
- [ ] **Outcome Status**: Complete a goal → Check outcome_status set
- [ ] **Event Tagging**: Check events → Should have beta=true
- [ ] **Anonymization**: Check telemetry → IDs should be anonymized

---

## Troubleshooting

### Issue: Signup not blocking

**Check**:
1. `CLOSED_BETA=true` in environment?
2. `CLOSED_BETA_ALLOWLIST` set correctly?
3. Server restarted after env change?

### Issue: Telemetry not recording

**Check**:
1. Migration run successfully?
2. `beta_telemetry` table exists?
3. User ID correct in function calls?

### Issue: Operator panel empty

**Check**:
1. Goals created in last 24h?
2. Database connection working?
3. Check browser console for errors

### Issue: Outcome status not set

**Check**:
1. Execution completed?
2. `verifyOutcome()` called?
3. Check execution logs for errors

---

## SQL Verification Queries

### Check All Telemetry
```sql
SELECT 
  anonymized_user_id,
  goal_id,
  time_to_first_hesitation_seconds,
  stop_all_count,
  resumed_runs_count,
  repeated_instructions_count,
  day_2_return,
  responsibilities_delegated
FROM beta_telemetry
ORDER BY created_at DESC
LIMIT 10;
```

### Check Beta Interactions
```sql
SELECT 
  anonymized_user_id,
  event_kind,
  message,
  created_at
FROM beta_interactions
ORDER BY created_at DESC
LIMIT 20;
```

### Check Outcome Statuses
```sql
SELECT 
  id,
  intent_text,
  status,
  outcome_status,
  outcome_notes,
  outcome_verified_at
FROM goals
WHERE outcome_status IS NOT NULL
ORDER BY created_at DESC
LIMIT 10;
```

### Check Event Tagging
```sql
SELECT 
  kind,
  data_json->>'beta' as beta_tag,
  created_at
FROM execution_events
WHERE data_json->>'beta' = 'true'
ORDER BY created_at DESC
LIMIT 20;
```

---

## Success Criteria

All tests should pass:
- ✅ Signup blocking works
- ✅ Telemetry records all metrics
- ✅ Operator panel shows data
- ✅ Outcome verification works
- ✅ Event tagging works
- ✅ Anonymization works

---

**Status**: ✅ **TEST SCRIPT READY**

Run through all test cases to verify everything works 100%.
