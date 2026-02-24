# Migration Verification Results Guide

## Expected Results

### Query 1: Check if `stripe_events` table exists
```sql
SELECT EXISTS (
  SELECT 1 FROM information_schema.tables
  WHERE table_schema='public' AND table_name='stripe_events'
) AS stripe_events_exists;
```

**Expected Result:**
```
stripe_events_exists
--------------------
true
```

**If `false`:**
- Migration hasn't run yet
- Run the migration: `supabase/migrations/008_billing_hardening.sql`

### Query 2: Check if `resolve_user_entitlements` function exists
```sql
SELECT proname FROM pg_proc WHERE proname='resolve_user_entitlements';
```

**Expected Result:**
```
proname
-------------------
resolve_user_entitlements
```

**If empty/no rows:**
- Function wasn't created
- Re-run the migration or check for errors

## Complete Verification Checklist

Run these queries to verify everything:

### 1. Check all tables and functions
```sql
-- Stripe events table
SELECT EXISTS (
  SELECT 1 FROM information_schema.tables
  WHERE table_schema='public' AND table_name='stripe_events'
) AS stripe_events_exists;

-- Functions
SELECT proname FROM pg_proc 
WHERE proname IN ('resolve_user_entitlements', 'use_invite_code')
ORDER BY proname;
```

### 2. Check user_subscriptions columns
```sql
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'user_subscriptions'
AND column_name IN (
  'stripe_customer_id',
  'stripe_subscription_id',
  'status',
  'plan_id',
  'current_period_end',
  'cancel_at_period_end'
)
ORDER BY column_name;
```

**Expected:** Should return 6 rows (one for each column)

### 3. Test the function (with a test user_id)
```sql
-- Replace with an actual user_id from your users table
SELECT * FROM resolve_user_entitlements('your-user-id-here'::UUID);
```

**Expected:** Should return one row with:
- `plan_id`: 'free' or 'pro'
- `effective_plan_id`: 'free' or 'pro'
- `max_runs_per_day`: number or null
- `max_actions_per_run`: number
- `max_sends_per_run`: number
- `autopilot_modes`: array
- `status`: 'active' or subscription status

### 4. Check indexes
```sql
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename = 'stripe_events' 
AND indexdef LIKE '%event_id%';
```

**Expected:** Should return at least one index on `event_id`

### 5. Check RLS policies
```sql
SELECT schemaname, tablename, policyname 
FROM pg_policies 
WHERE tablename = 'stripe_events'
ORDER BY tablename, policyname;
```

**Expected:** Should return at least one policy for `stripe_events`

## If Migration Failed

### Common Issues

**1. "relation already exists"**
- ✅ This is OK - means table already exists
- Migration uses `IF NOT EXISTS` so it's safe

**2. "function already exists"**
- ✅ This is OK - migration uses `CREATE OR REPLACE`
- Function will be updated if it exists

**3. "permission denied"**
- ❌ Need to run as database owner
- Use Supabase SQL Editor (has full permissions)

**4. "column already exists"**
- ✅ This is OK - migration checks before adding
- Safe to ignore

## Next Steps After Verification

Once verification passes:

1. ✅ **Configure Stripe** (see `NEXT_STEPS.md` → Step 2)
   - Create Stripe account
   - Create Pro product
   - Get Price ID
   - Update database

2. ✅ **Set up webhook** (see `NEXT_STEPS.md` → Step 2)
   - Configure endpoint in Stripe Dashboard
   - Copy webhook secret
   - Add to environment variables

3. ✅ **Test locally** (see `NEXT_STEPS.md` → Step 3)
   - Install Stripe CLI
   - Test webhook forwarding
   - Test purchase flow

4. ✅ **Set up cron jobs** (see `NEXT_STEPS.md` → Step 4)
   - Configure reconciliation job
   - Set CRON_SECRET

## Quick Verification Script

Run all checks at once:

```sql
-- Complete verification
SELECT 
  'stripe_events table' AS check_name,
  CASE WHEN EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema='public' AND table_name='stripe_events'
  ) THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
UNION ALL
SELECT 
  'resolve_user_entitlements function' AS check_name,
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_proc WHERE proname='resolve_user_entitlements'
  ) THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
UNION ALL
SELECT 
  'use_invite_code function' AS check_name,
  CASE WHEN EXISTS (
    SELECT 1 FROM pg_proc WHERE proname='use_invite_code'
  ) THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
UNION ALL
SELECT 
  'stripe_customer_id column' AS check_name,
  CASE WHEN EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='user_subscriptions' AND column_name='stripe_customer_id'
  ) THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status
UNION ALL
SELECT 
  'status column' AS check_name,
  CASE WHEN EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name='user_subscriptions' AND column_name='status'
  ) THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status;
```

This will show a quick status of all key components.
