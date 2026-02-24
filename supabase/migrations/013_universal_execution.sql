-- Universal Execution System
-- Adds intentText, CUSTOM_EXECUTION type, and execution plan support

-- Add intentText to goals
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS intent_text TEXT;

-- Add constraints JSONB for execution preferences
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS constraints_json JSONB DEFAULT '{}';

-- Add execution plan storage
ALTER TABLE public.execution_runs
  ADD COLUMN IF NOT EXISTS execution_plan JSONB DEFAULT '[]';

-- Update goal type constraint to include CUSTOM_EXECUTION
ALTER TABLE public.goals
  DROP CONSTRAINT IF EXISTS goals_type_check;

ALTER TABLE public.goals
  ADD CONSTRAINT goals_type_check
  CHECK (type IN ('GET_CLIENTS', 'APPLY_JOBS', 'RUN_SOCIAL', 'CUSTOM_EXECUTION'));

-- Extend event kinds for universal execution
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN (
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed'
  ));

-- Add index for intent_text search
CREATE INDEX IF NOT EXISTS idx_goals_intent_text ON public.goals USING gin(to_tsvector('english', intent_text));

-- Add index for constraints_json
CREATE INDEX IF NOT EXISTS idx_goals_constraints ON public.goals USING gin(constraints_json);
