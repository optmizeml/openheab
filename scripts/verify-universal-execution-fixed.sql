-- Enhanced Verification Script for Universal Execution System Migration
-- Run this in Supabase SQL Editor after running 013_universal_execution.sql
-- This version shows detailed results for each check

-- 1. Check intent_text column exists
SELECT 
  'intent_text column' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'public'
      AND table_name = 'goals' 
      AND column_name = 'intent_text'
    ) THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END AS status;

-- 2. Check constraints_json column exists
SELECT 
  'constraints_json column' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'public'
      AND table_name = 'goals' 
      AND column_name = 'constraints_json'
    ) THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END AS status;

-- 3. Check execution_plan column exists
SELECT 
  'execution_plan column' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'public'
      AND table_name = 'execution_runs' 
      AND column_name = 'execution_plan'
    ) THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END AS status;

-- 4. Check CUSTOM_EXECUTION is allowed in goals.type
SELECT 
  'CUSTOM_EXECUTION type allowed' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.check_constraints
      WHERE constraint_schema = 'public'
      AND constraint_name = 'goals_type_check'
      AND check_clause LIKE '%CUSTOM_EXECUTION%'
    ) THEN '✅ ALLOWED'
    ELSE '❌ NOT ALLOWED'
  END AS status;

-- 5. Check new event kinds are allowed (check for at least one)
SELECT 
  'New event kinds allowed' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.check_constraints
      WHERE constraint_schema = 'public'
      AND constraint_name = 'execution_events_kind_check'
      AND (
        check_clause LIKE '%intent_received%'
        OR check_clause LIKE '%plan_generated%'
        OR check_clause LIKE '%plan_step_started%'
      )
    ) THEN '✅ ALLOWED'
    ELSE '❌ NOT ALLOWED'
  END AS status;

-- 6. Check intent_text index exists
SELECT 
  'intent_text index' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM pg_indexes 
      WHERE schemaname = 'public'
      AND indexname = 'idx_goals_intent_text'
    ) THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END AS status;

-- 7. Check constraints_json index exists
SELECT 
  'constraints_json index' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM pg_indexes 
      WHERE schemaname = 'public'
      AND indexname = 'idx_goals_constraints'
    ) THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END AS status;

-- 8. Show actual constraint definitions (for debugging)
SELECT 
  'Current goals.type constraint' AS info,
  check_clause AS constraint_definition
FROM information_schema.check_constraints
WHERE constraint_schema = 'public'
AND constraint_name = 'goals_type_check';

SELECT 
  'Current execution_events.kind constraint' AS info,
  check_clause AS constraint_definition
FROM information_schema.check_constraints
WHERE constraint_schema = 'public'
AND constraint_name = 'execution_events_kind_check';

-- 9. Summary
SELECT 
  '=== VERIFICATION SUMMARY ===' AS summary,
  'Review the checks above. All should show ✅ EXISTS or ✅ ALLOWED' AS message;
