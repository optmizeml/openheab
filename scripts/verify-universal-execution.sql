-- Verification Script for Universal Execution System Migration
-- Run this in Supabase SQL Editor after running 013_universal_execution.sql

-- 1. Check intent_text column exists
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'goals' AND column_name = 'intent_text'
    ) THEN '✅ intent_text column exists'
    ELSE '❌ intent_text column missing'
  END AS intent_text_check;

-- 2. Check constraints_json column exists
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'goals' AND column_name = 'constraints_json'
    ) THEN '✅ constraints_json column exists'
    ELSE '❌ constraints_json column missing'
  END AS constraints_json_check;

-- 3. Check execution_plan column exists
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'execution_runs' AND column_name = 'execution_plan'
    ) THEN '✅ execution_plan column exists'
    ELSE '❌ execution_plan column missing'
  END AS execution_plan_check;

-- 4. Check CUSTOM_EXECUTION is allowed in goals.type
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.check_constraints
      WHERE constraint_name = 'goals_type_check'
      AND check_clause LIKE '%CUSTOM_EXECUTION%'
    ) THEN '✅ CUSTOM_EXECUTION type allowed'
    ELSE '❌ CUSTOM_EXECUTION type not allowed'
  END AS custom_execution_check;

-- 5. Check new event kinds are allowed
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.check_constraints
      WHERE constraint_name = 'execution_events_kind_check'
      AND (
        check_clause LIKE '%intent_received%'
        OR check_clause LIKE '%plan_generated%'
        OR check_clause LIKE '%plan_step_started%'
      )
    ) THEN '✅ New event kinds allowed'
    ELSE '❌ New event kinds not allowed'
  END AS event_kinds_check;

-- 6. Check indexes exist
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM pg_indexes 
      WHERE indexname = 'idx_goals_intent_text'
    ) THEN '✅ intent_text index exists'
    ELSE '❌ intent_text index missing'
  END AS intent_text_index_check;

SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM pg_indexes 
      WHERE indexname = 'idx_goals_constraints'
    ) THEN '✅ constraints_json index exists'
    ELSE '❌ constraints_json index missing'
  END AS constraints_index_check;

-- 7. Summary
SELECT 
  'Migration Verification Complete' AS status,
  'If all checks show ✅, migration was successful!' AS message;
