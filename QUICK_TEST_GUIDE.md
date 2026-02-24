# Quick Test Guide
**Fast verification of beta features**

---

## 🚀 Quick Start

### 1. Set Environment Variables

Add to `.env.local`:
```bash
CLOSED_BETA=true
CLOSED_BETA_ALLOWLIST=test@example.com,allowed@example.com
NEXT_PUBLIC_CLOSED_BETA=true
```

### 2. Run Migration

Execute in Supabase SQL Editor:
```sql
-- Copy contents of: supabase/migrations/024_closed_beta.sql
```

### 3. Restart Server

```bash
npm run dev
```

---

## ✅ Test 1: Signup Blocking (2 minutes)

### Test Non-Allowlist Email

1. Go to `http://localhost:3000/auth/login`
2. Click "Don't have an account? Sign up"
3. Enter email: `blocked@example.com`
4. Enter password: `test123456`
5. Click "Create Account"

**Expected**: ❌ Error: "Closed beta access is limited..."

### Test Allowlist Email

1. Enter email: `test@example.com` (in allowlist)
2. Enter password: `test123456`
3. Click "Create Account"

**Expected**: ✅ Signup succeeds

### Verify Beta Badge

1. Log in with allowlist email
2. Go to `/app`

**Expected**: ✅ "Closed beta" badge visible in chat header

---

## ✅ Test 2: Telemetry (5 minutes)

### Create Goal and Check Telemetry

1. Log in
2. Create goal: "Send an email to test@example.com"
3. Wait for goal creation

**Verify in Supabase SQL Editor**:
```sql
SELECT 
  anonymized_user_id,
  responsibilities_delegated,
  goal_id
FROM beta_telemetry
ORDER BY created_at DESC
LIMIT 1;
```

**Expected**: ✅ Row with `responsibilities_delegated` > 0

### Test STOP ALL

1. Create a goal
2. Wait for execution to start
3. Click "Stop All" button
4. Wait for confirmation

**Verify**:
```sql
SELECT stop_all_count
FROM beta_telemetry
WHERE goal_id = '<your_goal_id>';
```

**Expected**: ✅ `stop_all_count = 1`

### Test Approval Tracking

1. Create goal requiring approval (e.g., "Send an email")
2. Wait for approval request
3. Approve the step

**Verify**:
```sql
SELECT 
  time_to_first_hesitation_seconds,
  resumed_runs_count
FROM beta_telemetry
WHERE goal_id = '<your_goal_id>';
```

**Expected**: ✅ Both fields populated

---

## ✅ Test 3: Operator Panel (2 minutes)

### Access Panel

1. Go to `http://localhost:3000/dev/operator-review`

**Expected**: ✅ Page loads with:
- Summary cards (Total, Failures, Partial, Blocked)
- Issues section (if any issues)
- All runs list

### Verify Data

**Check Summary Cards**:
- Should show counts from last 24h
- Should match database counts

**Check Issues Section**:
- Should highlight failures, partials, blocked runs
- Each should have "View" button

**Check Links**:
- Click "View" on any run
- Should open `/app?goal=<goal_id>`
- Should show goal's chat thread

---

## ✅ Test 4: Outcome Verification (3 minutes)

### Create Successful Goal

1. Create a simple goal that completes
2. Wait for completion

**Verify**:
```sql
SELECT 
  outcome_status,
  outcome_notes,
  outcome_verified_at
FROM goals
WHERE id = '<your_goal_id>';
```

**Expected**: ✅ `outcome_status = 'success'`

**Check Chat**: ✅ Should see "Done. All steps completed successfully."

### Create Blocked Goal

1. Create goal requiring integration (without connecting)
2. Wait for blocking

**Verify**:
```sql
SELECT outcome_status, outcome_notes
FROM goals
WHERE id = '<your_goal_id>';
```

**Expected**: ✅ `outcome_status = 'blocked'` with clear notes

**Check Chat**: ✅ Should see pause message explaining what's needed

---

## 🧪 SQL Verification Queries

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

## ✅ Success Checklist

After running all tests:

- [ ] Signup blocks non-allowlist emails
- [ ] Signup allows allowlist emails
- [ ] Beta badge visible in chat header
- [ ] Telemetry records responsibilities delegated
- [ ] STOP ALL increments count
- [ ] Approval tracking works
- [ ] Operator panel loads and shows data
- [ ] Outcome status set correctly
- [ ] Events tagged with beta=true
- [ ] User IDs anonymized in telemetry

---

## 🐛 Troubleshooting

### Signup Not Blocking
- Check `CLOSED_BETA=true` in environment
- Restart server after env change
- Check browser console for errors

### Telemetry Not Recording
- Verify migration ran successfully
- Check `beta_telemetry` table exists
- Check function calls include userId

### Operator Panel Empty
- Check goals created in last 24h
- Check database connection
- Check browser console for errors

### Outcome Status Not Set
- Check execution completed
- Check `verifyOutcome()` called
- Check execution logs

---

## 📊 Expected Results

### Telemetry Table
- Should have rows for each goal
- `anonymized_user_id` should be shortened (not full UUID)
- Metrics should populate as actions occur

### Beta Interactions Table
- Should have rows for each event
- `event_kind` should match execution event kinds
- `anonymized_user_id` should be shortened

### Goals Table
- `outcome_status` should be set after execution
- `outcome_notes` should explain status
- `outcome_verified_at` should be timestamp

### Execution Events
- `data_json->>'beta'` should be `'true'` when CLOSED_BETA enabled
- All events should be tagged

---

**Time to Complete**: ~15 minutes

**Status**: ✅ **READY TO TEST**
