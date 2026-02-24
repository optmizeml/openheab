-- Verification Script for Deliverables System
-- Run this in Supabase SQL Editor after running 014_deliverables.sql

-- 1. Check deliverables table exists
SELECT 
  'deliverables table' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.tables 
      WHERE table_schema = 'public'
      AND table_name = 'deliverables'
    ) THEN '✅ EXISTS'
    ELSE '❌ MISSING'
  END AS status;

-- 2. Check columns exist
SELECT 
  'deliverables columns' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_schema = 'public'
      AND table_name = 'deliverables'
      AND column_name IN ('id', 'goal_id', 'type', 'title', 'content_json', 'content_text', 'status')
    ) THEN '✅ ALL COLUMNS EXIST'
    ELSE '❌ SOME COLUMNS MISSING'
  END AS status;

-- 3. Check deliverable_created event kind is allowed
SELECT 
  'deliverable_created event kind' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.check_constraints
      WHERE constraint_schema = 'public'
      AND constraint_name = 'execution_events_kind_check'
      AND check_clause LIKE '%deliverable_created%'
    ) THEN '✅ ALLOWED'
    ELSE '❌ NOT ALLOWED'
  END AS status;

-- 4. Check indexes exist
SELECT 
  'deliverables indexes' AS check_name,
  CASE 
    WHEN (
      SELECT COUNT(*) FROM pg_indexes 
      WHERE schemaname = 'public'
      AND tablename = 'deliverables'
      AND indexname IN ('idx_deliverables_goal_id', 'idx_deliverables_type', 'idx_deliverables_status')
    ) = 3 THEN '✅ ALL INDEXES EXIST'
    ELSE '❌ SOME INDEXES MISSING'
  END AS status;

-- 5. Check RLS is enabled
SELECT 
  'RLS enabled' AS check_name,
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM pg_tables
      WHERE schemaname = 'public'
      AND tablename = 'deliverables'
      AND rowsecurity = true
    ) THEN '✅ ENABLED'
    ELSE '❌ NOT ENABLED'
  END AS status;

-- 6. Summary
SELECT 
  '=== VERIFICATION COMPLETE ===' AS summary,
  'If all checks show ✅, deliverables system is ready!' AS message;
