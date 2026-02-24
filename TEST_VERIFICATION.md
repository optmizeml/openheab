# Beta Test Verification - Quick Checklist ✅

**Status**: Migration ✅ | Server Starting | Ready to Test

---

## ✅ Migration Status

Verified in Supabase:
- ✅ `beta_interactions` table exists
- ✅ `beta_telemetry` table exists
- ✅ `outcome_status` column added to `goals`
- ✅ `outcome_verified_at` column added to `goals`
- ✅ `outcome_notes` column added to `goals`

---

## 🧪 Test Checklist

### Test 1: Signup Blocking (2 min)

**Steps:**
1. Open `http://localhost:3000/auth/login`
2. Click "Don't have an account? Sign up"
3. Try email: `blocked@example.com`
4. Enter password: `test123456`
5. Click "Create Account"

**Expected**: ❌ Error message: "Closed beta access is limited. Please contact us for an invite."

**Then:**
6. Try email: `test@example.com` (in allowlist)
7. Enter password: `test123456`
8. Click "Create Account"

**Expected**: ✅ Signup succeeds, redirects to app

---

### Test 2: Beta Badge (1 min)

**Steps:**
1. Log in with `test@example.com`
2. Go to `/app` (main chat interface)

**Expected**: ✅ "Closed beta" badge visible in chat header (subtle, top-right)

---

### Test 3: Telemetry Recording (5 min)

**Steps:**
1. Log in
2. Create a goal: "Send an email to test@example.com"
3. Wait for goal creation and initial execution

**Verify in Supabase SQL Editor:**
```sql
SELECT 
  anonymized_user_id,
  responsibilities_delegated,
  goal_id,
  created_at
FROM beta_telemetry
ORDER BY created_at DESC
LIMIT 1;
```

**Expected**: 
- ✅ Row exists
- ✅ `responsibilities_delegated` > 0
- ✅ `anonymized_user_id` is shortened (not full UUID, ~15-20 chars)

---

### Test 4: STOP ALL Tracking (3 min)

**Steps:**
1. Create a goal that will execute
2. Wait for execution to start
3. Click "Stop All" button
4. Wait for confirmation

**Verify:**
```sql
SELECT 
  stop_all_count,
  goal_id,
  anonymized_user_id
FROM beta_telemetry
WHERE goal_id = '<your_goal_id>';
```

**Expected**: ✅ `stop_all_count = 1`

---

### Test 5: Operator Panel (2 min)

**Steps:**
1. Visit `http://localhost:3000/dev/operator-review`

**Expected**: ✅ Page loads with:
- Summary cards at top (Total, Failures, Partial, Blocked)
- Issues section (if any issues exist)
- All runs list below
- Each run has "View" button

**Test Link:**
2. Click "View" on any run

**Expected**: ✅ Opens `/app?goal=<goal_id>` and shows goal's chat thread

---

### Test 6: Outcome Verification (3 min)

**Steps:**
1. Create a simple goal that can complete successfully
2. Wait for completion

**Verify:**
```sql
SELECT 
  id,
  intent_text,
  outcome_status,
  outcome_notes,
  outcome_verified_at
FROM goals
WHERE id = '<your_goal_id>';
```

**Expected**: 
- ✅ `outcome_status = 'success'`
- ✅ `outcome_notes` contains explanation
- ✅ `outcome_verified_at` is timestamp

**Check Chat**: ✅ Should see completion message

---

### Test 7: Event Tagging (2 min)

**Verify all events are tagged with beta flag:**

```sql
SELECT 
  kind,
  data_json->>'beta' as beta_tag,
  created_at
FROM execution_events
WHERE data_json->>'beta' = 'true'
ORDER BY created_at DESC
LIMIT 10;
```

**Expected**: ✅ All recent events have `beta_tag = 'true'`

---

### Test 8: Beta Interactions Log (2 min)

**Verify interactions are logged:**

```sql
SELECT 
  anonymized_user_id,
  event_kind,
  message,
  created_at
FROM beta_interactions
ORDER BY created_at DESC
LIMIT 10;
```

**Expected**: 
- ✅ Rows exist for recent events
- ✅ `anonymized_user_id` is shortened
- ✅ `event_kind` matches execution event kinds

---

## 📊 Quick Verification Queries

Run these in Supabase SQL Editor to verify everything:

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
  responsibilities_delegated,
  created_at
FROM beta_telemetry
ORDER BY created_at DESC
LIMIT 10;
```

### Check Anonymization
```sql
-- Verify IDs are anonymized (not full UUIDs)
SELECT 
  anonymized_user_id,
  LENGTH(anonymized_user_id) as id_length
FROM beta_telemetry
LIMIT 5;
-- Should show ~15-20 chars (not 36-char UUIDs)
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

---

## ✅ Success Criteria

All tests pass if:
- [ ] Signup blocks non-allowlist emails
- [ ] Signup allows allowlist emails
- [ ] Beta badge visible in chat header
- [ ] Telemetry records responsibilities delegated
- [ ] STOP ALL increments count
- [ ] Operator panel loads and shows data
- [ ] Outcome status set correctly
- [ ] Events tagged with beta=true
- [ ] User IDs anonymized in telemetry
- [ ] Beta interactions logged

---

## 🐛 Troubleshooting

### Signup Not Blocking
- Check `.env.local` has `CLOSED_BETA=true`
- Restart server after env change
- Check browser console for errors
- Verify allowlist format: `email1@example.com,email2@example.com`

### Telemetry Not Recording
- Verify migration ran (tables exist)
- Check `beta_telemetry` table exists
- Check function calls include userId
- Check browser console for errors

### Operator Panel Empty
- Check goals created in last 24h
- Verify database connection
- Check browser console for errors
- Verify you're logged in

### Outcome Status Not Set
- Check execution completed
- Verify `verifyOutcome()` called
- Check execution logs
- Check goal status is 'completed'

---

**Time to Complete**: ~20 minutes

**Status**: ✅ **READY TO TEST**
