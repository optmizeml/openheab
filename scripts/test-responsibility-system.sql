-- Test Script: Universal Responsibility System
-- Run this after migration 022_universal_responsibility.sql

-- ============================================
-- TEST 1: Verify Migration Applied
-- ============================================
SELECT 
  'Migration Check' as test_name,
  CASE 
    WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'responsibilities') 
    THEN '✅ PASS: responsibilities table exists'
    ELSE '❌ FAIL: responsibilities table missing'
  END as result;

SELECT 
  'Tables Check' as test_name,
  COUNT(*) as tables_created
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN (
    'responsibilities',
    'context_classifications',
    'state_transitions',
    'strategy_objects',
    'negative_intelligence',
    'outcome_ownership'
  );

-- ============================================
-- TEST 2: Responsibility Creation Test
-- ============================================
-- This test verifies that creating a goal also creates a responsibility
-- (This will be tested via API, but we can check if responsibilities exist)

SELECT 
  'Responsibility Creation' as test_name,
  COUNT(*) as total_responsibilities,
  COUNT(DISTINCT domain) as domains_covered,
  COUNT(DISTINCT state) as states_tracked
FROM public.responsibilities;

-- Check if responsibilities are linked to goals
SELECT 
  'Goal Linking' as test_name,
  COUNT(*) as responsibilities_with_goals,
  COUNT(*) FILTER (WHERE goal_id IS NOT NULL) as linked_to_goals
FROM public.responsibilities;

-- ============================================
-- TEST 3: Context Classification Test
-- ============================================
SELECT 
  'Context Classification' as test_name,
  COUNT(*) as total_classifications,
  COUNT(DISTINCT detected_domain) as domains_detected,
  AVG(confidence) as avg_confidence
FROM public.context_classifications;

-- ============================================
-- TEST 4: State Transitions Test
-- ============================================
SELECT 
  'State Transitions' as test_name,
  COUNT(*) as total_transitions,
  COUNT(DISTINCT responsibility_id) as responsibilities_with_transitions,
  COUNT(DISTINCT to_state) as unique_states_reached
FROM public.state_transitions;

-- ============================================
-- TEST 5: Negative Intelligence Test
-- ============================================
SELECT 
  'Negative Intelligence' as test_name,
  COUNT(*) as total_prevented_actions,
  COUNT(*) FILTER (WHERE action_type = 'forbidden') as forbidden_count,
  COUNT(*) FILTER (WHERE action_type = 'waste') as waste_count,
  COUNT(*) FILTER (WHERE action_type = 'harm') as harm_count
FROM public.negative_intelligence;

-- ============================================
-- TEST 6: Outcome Ownership Test
-- ============================================
SELECT 
  'Outcome Ownership' as test_name,
  COUNT(*) as total_outcomes,
  COUNT(*) FILTER (WHERE achieved = true) as achieved_count,
  COUNT(*) FILTER (WHERE achieved = false) as failed_count,
  COUNT(*) FILTER (WHERE verified_at IS NOT NULL) as verified_count
FROM public.outcome_ownership;

-- ============================================
-- TEST 7: Sample Data Inspection
-- ============================================
-- Show sample responsibilities
SELECT 
  id,
  domain,
  archetype,
  state,
  cadence,
  outcome
FROM public.responsibilities
ORDER BY created_at DESC
LIMIT 5;

-- Show recent state transitions
SELECT 
  st.responsibility_id,
  st.from_state,
  st.to_state,
  st.trigger_event,
  st.created_at
FROM public.state_transitions st
ORDER BY st.created_at DESC
LIMIT 5;

-- Show recent negative intelligence events
SELECT 
  ni.responsibility_id,
  ni.action_type,
  ni.action_description,
  ni.reason,
  ni.prevented_at
FROM public.negative_intelligence ni
ORDER BY ni.prevented_at DESC
LIMIT 5;

-- Show recent outcome verifications
SELECT 
  oo.responsibility_id,
  oo.expected_outcome,
  oo.achieved,
  oo.failure_reason,
  oo.verified_at
FROM public.outcome_ownership oo
ORDER BY oo.created_at DESC
LIMIT 5;
