-- Fix Migration Issues
-- Run this if verification shows some checks failing
-- This will re-apply the migration safely

-- 1. Ensure intent_text column exists
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public'
    AND table_name = 'goals' 
    AND column_name = 'intent_text'
  ) THEN
    ALTER TABLE public.goals ADD COLUMN intent_text TEXT;
    RAISE NOTICE 'Added intent_text column';
  ELSE
    RAISE NOTICE 'intent_text column already exists';
  END IF;
END $$;

-- 2. Ensure constraints_json column exists
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public'
    AND table_name = 'goals' 
    AND column_name = 'constraints_json'
  ) THEN
    ALTER TABLE public.goals ADD COLUMN constraints_json JSONB DEFAULT '{}';
    RAISE NOTICE 'Added constraints_json column';
  ELSE
    RAISE NOTICE 'constraints_json column already exists';
  END IF;
END $$;

-- 3. Ensure execution_plan column exists
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public'
    AND table_name = 'execution_runs' 
    AND column_name = 'execution_plan'
  ) THEN
    ALTER TABLE public.execution_runs ADD COLUMN execution_plan JSONB DEFAULT '[]';
    RAISE NOTICE 'Added execution_plan column';
  ELSE
    RAISE NOTICE 'execution_plan column already exists';
  END IF;
END $$;

-- 4. Fix goals.type constraint
DO $$ 
BEGIN
  -- Drop existing constraint if it exists
  ALTER TABLE public.goals DROP CONSTRAINT IF EXISTS goals_type_check;
  
  -- Add new constraint with CUSTOM_EXECUTION
  ALTER TABLE public.goals
    ADD CONSTRAINT goals_type_check
    CHECK (type IN ('GET_CLIENTS', 'APPLY_JOBS', 'RUN_SOCIAL', 'CUSTOM_EXECUTION'));
  
  RAISE NOTICE 'Updated goals.type constraint to include CUSTOM_EXECUTION';
END $$;

-- 5. Fix execution_events.kind constraint
DO $$ 
BEGIN
  -- Drop existing constraint if it exists
  ALTER TABLE public.execution_events DROP CONSTRAINT IF EXISTS execution_events_kind_check;
  
  -- Add new constraint with all event kinds
  ALTER TABLE public.execution_events
    ADD CONSTRAINT execution_events_kind_check
    CHECK (kind IN (
      'action', 'result', 'error', 'metric', 'info', 'warning',
      'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
      'plan_step_simulated', 'integration_required', 'user_input_requested',
      'execution_paused', 'execution_resumed', 'execution_completed'
    ));
  
  RAISE NOTICE 'Updated execution_events.kind constraint with new event kinds';
END $$;

-- 6. Create indexes if they don't exist
CREATE INDEX IF NOT EXISTS idx_goals_intent_text 
  ON public.goals USING gin(to_tsvector('english', intent_text));

CREATE INDEX IF NOT EXISTS idx_goals_constraints 
  ON public.goals USING gin(constraints_json);

-- 7. Final verification
SELECT 
  '=== FIX APPLIED ===' AS status,
  'Run verify-universal-execution-fixed.sql to verify all checks pass' AS next_step;
