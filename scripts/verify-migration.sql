-- Verification queries for 008_billing_hardening.sql migration
-- Run these after applying the migration to verify everything is set up correctly

-- 1. Check stripe_events table exists
SELECT EXISTS (
  SELECT FROM information_schema.tables 
  WHERE table_schema = 'public' 
  AND table_name = 'stripe_events'
) AS stripe_events_exists;

-- 2. Check unique index on event_id
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename = 'stripe_events' 
AND indexdef LIKE '%event_id%';

-- 3. Check resolve_user_entitlements function exists
SELECT proname, prosrc 
FROM pg_proc 
WHERE proname = 'resolve_user_entitlements';

-- 4. Check use_invite_code function exists
SELECT proname, prosrc 
FROM pg_proc 
WHERE proname = 'use_invite_code';

-- 5. Check user_subscriptions has all required fields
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

-- 6. Test resolve_user_entitlements function (replace with actual user_id)
-- SELECT * FROM resolve_user_entitlements('00000000-0000-0000-0000-000000000000'::UUID);

-- 7. Check subscription plans have stripe_price_id set
SELECT id, name, stripe_price_id 
FROM subscription_plans
ORDER BY id;

-- 8. Check RLS policies
SELECT schemaname, tablename, policyname 
FROM pg_policies 
WHERE tablename IN ('stripe_events', 'user_subscriptions', 'beta_invite_codes')
ORDER BY tablename, policyname;
