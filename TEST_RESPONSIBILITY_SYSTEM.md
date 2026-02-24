# Testing Universal Responsibility System

## Migration Status

Run this SQL to verify migration:

```sql
-- Check if tables exist
SELECT table_name 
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
```

## Test 1: Responsibility Creation

### Manual Test
1. Create a new goal via UI or API
2. Check if a responsibility was created:

```sql
SELECT 
  r.id,
  r.domain,
  r.archetype,
  r.state,
  r.outcome,
  cc.detected_domain,
  cc.confidence
FROM responsibilities r
LEFT JOIN context_classifications cc ON cc.responsibility_id = r.id
ORDER BY r.created_at DESC
LIMIT 5;
```

### Expected Result
- Responsibility created with correct domain
- Context classification recorded
- Initial state is `pre_validation`
- State transition recorded

## Test 2: Negative Intelligence

### Test Cases

#### Case 1: Block Scaling When Blocked
```sql
-- Create a responsibility in blocked state
INSERT INTO responsibilities (user_id, outcome, domain, state)
VALUES ('[USER_ID]', 'Test', 'business', 'blocked')
RETURNING id;

-- Try to scale (should be blocked)
-- This is tested via the checkNegativeIntelligence function
```

#### Case 2: Block Harmful Actions
```sql
-- Create responsibility with harm conditions
INSERT INTO responsibilities (user_id, outcome, domain, stop_conditions_json)
VALUES (
  '[USER_ID]',
  'Test',
  'business',
  '{"harm": ["spam"]}'::jsonb
)
RETURNING id;
```

#### Case 3: Block Wasteful Actions
```sql
-- Create responsibility with budget constraint
INSERT INTO responsibilities (user_id, outcome, domain, constraints_json)
VALUES (
  '[USER_ID]',
  'Test',
  'business',
  '{"budget": 100}'::jsonb
)
RETURNING id;
```

### Verify Negative Intelligence Logged
```sql
SELECT 
  ni.action_type,
  ni.action_description,
  ni.reason,
  ni.prevented_at
FROM negative_intelligence ni
ORDER BY ni.prevented_at DESC
LIMIT 10;
```

## Test 3: Outcome Ownership

### Test Success Condition
```sql
-- Create goal with metrics
INSERT INTO goals (user_id, type, status, input_json)
VALUES ('[USER_ID]', 'GET_CLIENTS', 'running', '{"capacity": 10}'::jsonb)
RETURNING id;

-- Create responsibility with success condition
INSERT INTO responsibilities (user_id, goal_id, outcome, domain, stop_conditions_json)
VALUES (
  '[USER_ID]',
  '[GOAL_ID]',
  'Acquire 10 clients',
  'business',
  '{"success": ["pipeline_reaches_10_clients"]}'::jsonb
)
RETURNING id;

-- Create metric showing success
INSERT INTO outcome_metrics (goal_id, key, value)
VALUES ('[GOAL_ID]', 'qualified_leads', 10);

-- Verify outcome (via verifyOutcome function)
```

### Test Failure Condition
```sql
-- Create responsibility with failure condition
INSERT INTO responsibilities (user_id, goal_id, outcome, domain, stop_conditions_json)
VALUES (
  '[USER_ID]',
  '[GOAL_ID]',
  'Get clients',
  'business',
  '{"failure": ["conversion_rate_below_0.01"]}'::jsonb
)
RETURNING id;

-- Create metrics showing failure
INSERT INTO outcome_metrics (goal_id, key, value)
VALUES 
  ('[GOAL_ID]', 'emails_sent', 100),
  ('[GOAL_ID]', 'replies_received', 0);

-- Verify outcome (should detect failure)
```

### Verify Outcome Records
```sql
SELECT 
  oo.expected_outcome,
  oo.actual_outcome,
  oo.achieved,
  oo.failure_reason,
  oo.verified_at
FROM outcome_ownership oo
ORDER BY oo.created_at DESC
LIMIT 10;
```

## Test 4: State Transitions

### Verify State History
```sql
SELECT 
  st.responsibility_id,
  st.from_state,
  st.to_state,
  st.trigger_event,
  st.created_at
FROM state_transitions st
ORDER BY st.created_at DESC
LIMIT 10;
```

## Quick Verification Query

Run this to see overall system health:

```sql
SELECT 
  'Responsibilities' as component,
  COUNT(*) as count,
  COUNT(DISTINCT domain) as domains,
  COUNT(DISTINCT state) as states
FROM responsibilities
UNION ALL
SELECT 
  'Context Classifications',
  COUNT(*),
  COUNT(DISTINCT detected_domain),
  NULL
FROM context_classifications
UNION ALL
SELECT 
  'State Transitions',
  COUNT(*),
  COUNT(DISTINCT to_state),
  NULL
FROM state_transitions
UNION ALL
SELECT 
  'Negative Intelligence',
  COUNT(*),
  COUNT(DISTINCT action_type),
  NULL
FROM negative_intelligence
UNION ALL
SELECT 
  'Outcome Ownership',
  COUNT(*),
  COUNT(*) FILTER (WHERE achieved = true),
  COUNT(*) FILTER (WHERE achieved = false)
FROM outcome_ownership;
```

## Running Automated Tests

Use the TypeScript test script:

```bash
# Run via Node.js (if set up)
npx tsx scripts/test-responsibility-system.ts

# Or import and run in your test environment
```

## Expected Results

✅ **Responsibility Creation:**
- Every goal creates a responsibility
- Domain and archetype classified correctly
- Initial state is `pre_validation`
- Context classification recorded

✅ **Negative Intelligence:**
- Blocks scaling when state is `blocked` or `under_converting`
- Blocks actions that violate harm conditions
- Blocks high-cost actions when budget is low
- Logs all prevented actions

✅ **Outcome Ownership:**
- Verifies success conditions
- Detects failure conditions
- Records outcomes in `outcome_ownership` table
- Triggers state transitions based on outcomes
