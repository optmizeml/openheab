# Migration Verification Guide

## Quick Verification (Recommended)

### Option 1: Supabase SQL Editor (Easiest)

1. **Open Supabase Dashboard → SQL Editor**
2. **Run the enhanced verification script:**
   - Copy contents of `scripts/verify-universal-execution-fixed.sql`
   - Paste and run in SQL Editor
   - Review all results

**Expected Output:**
```
✅ EXISTS - intent_text column
✅ EXISTS - constraints_json column
✅ EXISTS - execution_plan column
✅ ALLOWED - CUSTOM_EXECUTION type allowed
✅ ALLOWED - New event kinds allowed
✅ EXISTS - intent_text index
✅ EXISTS - constraints_json index
```

### Option 2: Local Script (If you have .env.local)

```bash
node scripts/verify-migration-local.js
```

This requires:
- `NEXT_PUBLIC_SUPABASE_URL` in `.env.local`
- `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`

## If Some Checks Fail

### Run the Fix Script

1. **Open Supabase Dashboard → SQL Editor**
2. **Run the fix script:**
   - Copy contents of `scripts/fix-migration-issues.sql`
   - Paste and run in SQL Editor
   - Review the notices (should show what was added/fixed)

3. **Re-run verification:**
   - Run `scripts/verify-universal-execution-fixed.sql` again
   - All checks should now pass

## Manual Verification Queries

If you want to check specific items manually:

### Check Columns Exist

```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_schema = 'public'
AND (
  (table_name = 'goals' AND column_name IN ('intent_text', 'constraints_json'))
  OR (table_name = 'execution_runs' AND column_name = 'execution_plan')
)
ORDER BY table_name, column_name;
```

**Expected:** Should show 3 rows (intent_text, constraints_json, execution_plan)

### Check Constraints

```sql
-- Check goals.type constraint
SELECT constraint_name, check_clause
FROM information_schema.check_constraints
WHERE constraint_schema = 'public'
AND constraint_name = 'goals_type_check';
```

**Expected:** Should include `'CUSTOM_EXECUTION'` in the check_clause

```sql
-- Check execution_events.kind constraint
SELECT constraint_name, check_clause
FROM information_schema.check_constraints
WHERE constraint_schema = 'public'
AND constraint_name = 'execution_events_kind_check';
```

**Expected:** Should include `'intent_received'`, `'plan_generated'`, etc. in the check_clause

### Check Indexes

```sql
SELECT indexname, tablename
FROM pg_indexes
WHERE schemaname = 'public'
AND indexname IN ('idx_goals_intent_text', 'idx_goals_constraints');
```

**Expected:** Should show 2 rows

## Common Issues

### Issue: "Column does not exist" errors

**Solution:** Run `scripts/fix-migration-issues.sql` - it will add missing columns.

### Issue: Constraint doesn't include new values

**Solution:** The fix script drops and recreates constraints. Run it.

### Issue: Indexes missing

**Solution:** The fix script creates them with `IF NOT EXISTS`. Run it.

### Issue: "Permission denied" errors

**Solution:** 
- Ensure you're using the correct Supabase project
- Check you have admin/owner access
- Try using the Service Role key if available

## After Verification Passes

Once all checks show ✅:

1. ✅ Test fixed goals (GET_CLIENTS, APPLY_JOBS, RUN_SOCIAL)
2. ✅ Complete a goal to unlock custom goals
3. ✅ Test custom goals with "Do This For Me"
4. ✅ Monitor timeline for planning events

## Still Having Issues?

If verification still fails after running the fix script:

1. **Check Supabase logs** for any errors
2. **Verify you're in the correct project** in Supabase Dashboard
3. **Try running migration SQL manually** step by step
4. **Check for conflicting migrations** that might have run

The fix script is idempotent (safe to run multiple times), so you can run it again if needed.
