# Beta Setup - Complete Instructions ✅

---

## ✅ Step 1: Environment Variables - DONE

I've added the beta variables to your `.env.local`:

```bash
CLOSED_BETA=true
CLOSED_BETA_ALLOWLIST=test@example.com,allowed@example.com
NEXT_PUBLIC_CLOSED_BETA=true
```

**⚠️ Important**: Replace `test@example.com,allowed@example.com` with your actual test email addresses!

---

## 📋 Step 2: Run Migration in Supabase

### Quick Steps:

1. **Open Supabase Dashboard**
   - Go to your Supabase project
   - Click **SQL Editor** in the left sidebar

2. **Create New Query**
   - Click **New Query** button
   - Or use the SQL Editor tab

3. **Copy Migration SQL**
   - Open `supabase/migrations/024_closed_beta.sql`
   - Copy the entire file contents
   - Or use the ready-to-paste SQL in `MIGRATION_INSTRUCTIONS.md`

4. **Paste and Run**
   - Paste into SQL Editor
   - Click **Run** button (or press Cmd/Ctrl + Enter)
   - Wait for "Success" message

### Verify Migration:

Run this query in Supabase SQL Editor:

```sql
-- Check tables exist
SELECT 
  'beta_interactions' as table_name, 
  COUNT(*) as row_count 
FROM beta_interactions
UNION ALL
SELECT 
  'beta_telemetry', 
  COUNT(*) 
FROM beta_telemetry;

-- Check columns added to goals
SELECT 
  column_name, 
  data_type 
FROM information_schema.columns 
WHERE table_name = 'goals' 
  AND column_name IN ('outcome_status', 'outcome_verified_at', 'outcome_notes');
```

**Expected**: 
- Both tables should exist (row_count = 0 is fine)
- Should see 3 columns: `outcome_status`, `outcome_verified_at`, `outcome_notes`

---

## 🔄 Step 3: Restart Server

Your server is currently running (PID: 40011). Restart it to load new environment variables:

```bash
# Stop current server (Ctrl+C in terminal where it's running)
# Then restart:
npm run dev
```

**Verify**: Server should start without errors and show:
```
✓ Ready in X ms
○ Local: http://localhost:3000
```

---

## 🧪 Step 4: Run Tests

Follow `QUICK_TEST_GUIDE.md` or `RUN_BETA_TESTS.md` for detailed test steps.

### Quick Test Checklist:

1. **Signup Blocking** (2 min)
   - Try `blocked@example.com` → Should block ❌
   - Try `test@example.com` → Should allow ✅
   - Check chat header → Should show "Closed beta" badge

2. **Telemetry** (5 min)
   - Create a goal
   - Check `beta_telemetry` table has entry
   - Click STOP ALL → Check `stop_all_count` incremented

3. **Operator Panel** (2 min)
   - Visit `/dev/operator-review`
   - Should show summary cards and runs list

4. **Outcome Verification** (3 min)
   - Complete a goal
   - Check `outcome_status` set correctly

---

## ✅ Step 5: Verification Queries

Run these in Supabase SQL Editor to verify everything works:

### Check Telemetry Recording
```sql
SELECT 
  anonymized_user_id,
  responsibilities_delegated,
  stop_all_count,
  resumed_runs_count,
  created_at
FROM beta_telemetry
ORDER BY created_at DESC
LIMIT 5;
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
LIMIT 10;
```

### Check Outcome Statuses
```sql
SELECT 
  id,
  intent_text,
  outcome_status,
  outcome_notes,
  outcome_verified_at
FROM goals
WHERE outcome_status IS NOT NULL
ORDER BY created_at DESC
LIMIT 5;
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

---

## 📝 Next Steps

1. ✅ Environment variables set
2. ⏳ **Run migration** (Step 2 above)
3. ⏳ **Restart server** (Step 3 above)
4. ⏳ **Run tests** (Step 4 above)
5. ⏳ **Verify with SQL** (Step 5 above)

---

## 🐛 Troubleshooting

### Migration Fails
- Check you have admin access to Supabase
- Verify tables don't already exist (use `IF NOT EXISTS` in SQL)
- Check for syntax errors in SQL

### Environment Variables Not Working
- **Restart server** after adding variables
- Check `.env.local` is in project root
- Verify no typos: `CLOSED_BETA` (not `CLOSE_BETA`)

### Telemetry Not Recording
- Verify migration ran successfully
- Check `beta_telemetry` table exists
- Check browser console for errors
- Verify functions are called with userId

### Operator Panel Empty
- Check goals created in last 24h
- Verify database connection
- Check browser console for errors

---

## 📚 Reference Files

- `MIGRATION_INSTRUCTIONS.md` - Ready-to-paste SQL
- `RUN_BETA_TESTS.md` - Detailed test steps
- `QUICK_TEST_GUIDE.md` - Quick 15-min test
- `BETA_TEST_SCRIPT.md` - Comprehensive test suite

---

**Status**: ✅ **ENVIRONMENT VARIABLES SET**

**Next**: Run migration in Supabase, then restart server and test!
