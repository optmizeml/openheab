# Run Beta Tests - Step by Step
**Complete setup and testing guide**

---

## Step 1: Run Migration in Supabase

### Option A: Supabase Dashboard

1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor**
3. Click **New Query**
4. Copy the entire contents of `supabase/migrations/024_closed_beta.sql`
5. Paste into the SQL Editor
6. Click **Run** (or press Cmd/Ctrl + Enter)

### Option B: Supabase CLI

```bash
# If you have Supabase CLI installed
supabase db push
```

### Verify Migration

Run this query in Supabase SQL Editor:

```sql
-- Check tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('beta_interactions', 'beta_telemetry');

-- Check columns added to goals
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'goals' 
  AND column_name IN ('outcome_status', 'outcome_verified_at', 'outcome_notes');

-- Check indexes
SELECT indexname 
FROM pg_indexes 
WHERE tablename IN ('beta_interactions', 'beta_telemetry', 'goals')
  AND indexname LIKE 'idx_%';
```

**Expected**: Should see all tables, columns, and indexes listed.

---

## Step 2: Set Environment Variables

I'll add the beta variables to your `.env.local` file:

```bash
# Add these lines to .env.local
CLOSED_BETA=true
CLOSED_BETA_ALLOWLIST=test@example.com,allowed@example.com
NEXT_PUBLIC_CLOSED_BETA=true
```

**Note**: Replace `test@example.com,allowed@example.com` with your actual test emails.

---

## Step 3: Restart Server

```bash
# Stop current server (Ctrl+C if running)
# Then start fresh
npm run dev
```

**Verify**: Server should start without errors.

---

## Step 4: Run Tests

Follow the tests in order:

### Test 1: Signup Blocking

1. Open `http://localhost:3000/auth/login`
2. Click "Don't have an account? Sign up"
3. Try email: `blocked@example.com` → Should **BLOCK**
4. Try email: `test@example.com` (in allowlist) → Should **ALLOW**
5. After signup, check chat header → Should show "Closed beta" badge

### Test 2: Telemetry

1. Log in with allowlist email
2. Create a goal: "Send an email to test@example.com"
3. Wait for goal creation

**Verify in Supabase SQL Editor**:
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

**Expected**: Row with `responsibilities_delegated` > 0

### Test 3: STOP ALL Tracking

1. Create a goal
2. Wait for execution to start
3. Click "Stop All" button
4. Wait for confirmation

**Verify**:
```sql
SELECT 
  stop_all_count,
  goal_id
FROM beta_telemetry
WHERE goal_id = '<your_goal_id>';
```

**Expected**: `stop_all_count = 1`

### Test 4: Operator Panel

1. Visit `http://localhost:3000/dev/operator-review`
2. Should see:
   - Summary cards (Total, Failures, Partial, Blocked)
   - Issues section (if any)
   - All runs list
3. Click "View" on any run → Should open chat thread

### Test 5: Outcome Verification

1. Complete a goal successfully
2. Check outcome status:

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

**Expected**: `outcome_status = 'success'` with notes

---

## Step 5: Verification Queries

Run these queries to verify everything is working:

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

### Check Anonymization
```sql
-- Verify user IDs are anonymized (not full UUIDs)
SELECT 
  anonymized_user_id,
  LENGTH(anonymized_user_id) as id_length
FROM beta_telemetry
LIMIT 5;
-- Should show shortened IDs (not 36-char UUIDs)
```

---

## Success Checklist

After running all tests:

- [ ] Migration executed successfully
- [ ] Environment variables set
- [ ] Server restarted
- [ ] Signup blocks non-allowlist emails
- [ ] Signup allows allowlist emails
- [ ] Beta badge visible
- [ ] Telemetry records data
- [ ] STOP ALL increments count
- [ ] Operator panel loads
- [ ] Outcome status set correctly
- [ ] Events tagged with beta=true
- [ ] User IDs anonymized

---

## Troubleshooting

### Migration Fails
- Check Supabase connection
- Verify you have admin access
- Check for existing tables (use `IF NOT EXISTS`)

### Environment Variables Not Working
- Restart server after adding variables
- Check `.env.local` file location (should be in root)
- Verify no typos in variable names

### Telemetry Not Recording
- Check migration ran successfully
- Verify tables exist
- Check function calls include userId
- Check browser console for errors

### Operator Panel Empty
- Verify goals created in last 24h
- Check database connection
- Check browser console for errors

---

**Ready to test!** Follow steps 1-5 in order.
