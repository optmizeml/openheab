-- Phase 4: Recurring Responsibility Enhancements
-- Adds pause/resume support and improves recurring goal management

-- Add paused_at field to goals (for recurring goals)
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_goals_paused_at ON public.goals(paused_at) WHERE paused_at IS NOT NULL;

-- Update recurring goals cron to skip paused goals
-- (This is handled in application code, but index helps)

-- Add function to check if goal should run (considers paused state)
CREATE OR REPLACE FUNCTION public.should_run_recurring_goal(p_goal_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  goal_record RECORD;
BEGIN
  SELECT recurrence, next_run_at, paused_at, status
  INTO goal_record
  FROM public.goals
  WHERE id = p_goal_id;

  -- Don't run if paused
  IF goal_record.paused_at IS NOT NULL THEN
    RETURN FALSE;
  END IF;

  -- Don't run if not recurring
  IF goal_record.recurrence = 'once' OR goal_record.recurrence IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Don't run if next_run_at is in the future
  IF goal_record.next_run_at IS NULL OR goal_record.next_run_at > NOW() THEN
    RETURN FALSE;
  END IF;

  -- Don't run if status is not completed or running
  IF goal_record.status NOT IN ('completed', 'running') THEN
    RETURN FALSE;
  END IF;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
