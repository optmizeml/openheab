-- Recurring Goals and Execution Memory
-- Enables "forever-running" responsibilities and learning from outcomes

-- Add recurrence to goals
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS recurrence TEXT CHECK (recurrence IN ('once', 'daily', 'weekly', 'monthly', 'forever'));

ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS next_run_at TIMESTAMPTZ;

ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS last_completed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_goals_recurrence ON public.goals(recurrence);
CREATE INDEX IF NOT EXISTS idx_goals_next_run_at ON public.goals(next_run_at) WHERE next_run_at IS NOT NULL;

-- Execution memory table (learns from outcomes)
CREATE TABLE IF NOT EXISTS public.execution_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_type TEXT,
  intent_pattern TEXT, -- Pattern of intent (for matching similar goals)
  what_worked JSONB, -- Successful strategies, approaches, messages
  what_failed JSONB, -- Failed attempts, reasons
  user_preferences JSONB, -- User's preferred approaches
  response_patterns JSONB, -- How recipients respond
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_memory_user_id ON public.execution_memory(user_id);
CREATE INDEX idx_execution_memory_goal_type ON public.execution_memory(goal_type);

-- Enable RLS
ALTER TABLE public.execution_memory ENABLE ROW LEVEL SECURITY;

-- Users can view their own execution memory
CREATE POLICY "Users can view own execution memory" ON public.execution_memory
  FOR SELECT USING (auth.uid() = user_id);

-- Users can update their own execution memory
CREATE POLICY "Users can update own execution memory" ON public.execution_memory
  FOR UPDATE USING (auth.uid() = user_id);

-- Execution audit log (for enterprise trust)
CREATE TABLE IF NOT EXISTS public.execution_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES public.execution_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL, -- 'capability_executed', 'policy_decision', 'cap_check', 'approval_requested'
  capability TEXT,
  decision TEXT, -- Policy decision made
  params JSONB, -- Action parameters
  result JSONB, -- Action result
  risk_level TEXT, -- 'safe', 'sensitive', 'forbidden'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_audit_goal_id ON public.execution_audit(goal_id);
CREATE INDEX idx_execution_audit_run_id ON public.execution_audit(run_id);
CREATE INDEX idx_execution_audit_user_id ON public.execution_audit(user_id);
CREATE INDEX idx_execution_audit_action_type ON public.execution_audit(action_type);
CREATE INDEX idx_execution_audit_created_at ON public.execution_audit(created_at);

-- Enable RLS
ALTER TABLE public.execution_audit ENABLE ROW LEVEL SECURITY;

-- Users can view their own audit logs
CREATE POLICY "Users can view own audit logs" ON public.execution_audit
  FOR SELECT USING (auth.uid() = user_id);

-- Function to get execution memory for a goal type
CREATE OR REPLACE FUNCTION public.get_execution_memory(p_user_id UUID, p_goal_type TEXT)
RETURNS TABLE (
  what_worked JSONB,
  what_failed JSONB,
  user_preferences JSONB,
  response_patterns JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(em.what_worked, '{}'::JSONB),
    COALESCE(em.what_failed, '{}'::JSONB),
    COALESCE(em.user_preferences, '{}'::JSONB),
    COALESCE(em.response_patterns, '{}'::JSONB)
  FROM public.execution_memory em
  WHERE em.user_id = p_user_id
    AND (em.goal_type = p_goal_type OR em.goal_type IS NULL)
  ORDER BY em.updated_at DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update execution memory
CREATE OR REPLACE FUNCTION public.update_execution_memory(
  p_user_id UUID,
  p_goal_type TEXT,
  p_what_worked JSONB DEFAULT NULL,
  p_what_failed JSONB DEFAULT NULL,
  p_user_preferences JSONB DEFAULT NULL,
  p_response_patterns JSONB DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  memory_id UUID;
BEGIN
  -- Get or create memory record
  SELECT id INTO memory_id
  FROM public.execution_memory
  WHERE user_id = p_user_id
    AND (goal_type = p_goal_type OR (goal_type IS NULL AND p_goal_type IS NULL))
  LIMIT 1;

  IF memory_id IS NULL THEN
    INSERT INTO public.execution_memory (
      user_id, goal_type, what_worked, what_failed, user_preferences, response_patterns
    )
    VALUES (
      p_user_id, p_goal_type,
      COALESCE(p_what_worked, '{}'::JSONB),
      COALESCE(p_what_failed, '{}'::JSONB),
      COALESCE(p_user_preferences, '{}'::JSONB),
      COALESCE(p_response_patterns, '{}'::JSONB)
    )
    RETURNING id INTO memory_id;
  ELSE
    UPDATE public.execution_memory
    SET
      what_worked = COALESCE(p_what_worked, what_worked),
      what_failed = COALESCE(p_what_failed, what_failed),
      user_preferences = COALESCE(p_user_preferences, user_preferences),
      response_patterns = COALESCE(p_response_patterns, response_patterns),
      updated_at = NOW()
    WHERE id = memory_id;
  END IF;

  RETURN memory_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
