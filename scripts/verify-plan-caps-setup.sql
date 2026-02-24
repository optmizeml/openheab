-- Verification Script for Plan Caps Setup
-- Run this in Supabase SQL Editor after running 015_user_plans.sql

-- 1. Check user_plans table exists
SELECT 
  'user_plans table' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_schema = 'public'
      AND table_name = 'user_plans'
    ) THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END AS status;

-- 2. Check daily_execution_counts table exists
SELECT 
  'daily_execution_counts table' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_schema = 'public'
      AND table_name = 'daily_execution_counts'
    ) THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END AS status;

-- 3. Check RPC functions exist
SELECT 
  'RPC functions' AS check_name,
  CASE 
    WHEN (
      SELECT COUNT(*) FROM information_schema.routines 
      WHERE routine_schema = 'public' 
      AND routine_name IN ('get_user_plan', 'get_daily_execution_count', 'increment_email_count', 'increment_exec_count')
    ) = 4 THEN '✅ ALL FUNCTIONS EXIST'
    ELSE '❌ SOME FUNCTIONS MISSING'
  END AS status;

-- 4. Check indexes exist
SELECT 
  'Indexes' AS check_name,
  CASE 
    WHEN (
      SELECT COUNT(*) FROM pg_indexes 
      WHERE schemaname = 'public'
      AND tablename IN ('user_plans', 'daily_execution_counts')
      AND indexname IN ('idx_user_plans_user_id', 'idx_user_plans_tier', 'idx_daily_execution_counts_user_date', 'idx_daily_execution_counts_date')
    ) = 4 THEN '✅ ALL INDEXES EXIST'
    ELSE '❌ SOME INDEXES MISSING'
  END AS status;

-- 5. Check RLS is enabled
SELECT 
  'RLS enabled' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM pg_tables
      WHERE schemaname = 'public'
      AND tablename IN ('user_plans', 'daily_execution_counts')
      AND rowsecurity = true
    ) THEN '✅ ENABLED'
    ELSE '❌ NOT ENABLED'
  END AS status;

-- 6. Check event kinds include new types
SELECT 
  'Event kinds' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.check_constraints
      WHERE constraint_schema = 'public'
      AND constraint_name = 'execution_events_kind_check'
      AND check_clause LIKE '%upgrade_required%'
      AND check_clause LIKE '%rate_limited%'
      AND check_clause LIKE '%cap_reached%'
    ) THEN '✅ NEW EVENT KINDS ADDED'
    ELSE '❌ EVENT KINDS MISSING'
  END AS status;

-- 7. Test get_user_plan function (should return FREE defaults)
SELECT 
  'get_user_plan function' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM get_user_plan('00000000-0000-0000-0000-000000000000'::uuid)
      WHERE plan_tier = 'FREE'
      AND daily_email_cap = 10
      AND daily_exec_cap = 5
    ) THEN '✅ WORKS (returns FREE defaults)'
    ELSE '❌ NOT WORKING'
  END AS status;

-- 8. Summary
SELECT 
  '=== VERIFICATION COMPLETE ===' AS summary,
  'If all checks show ✅, plan caps system is ready!' AS message;
