-- Canonical step_id for idempotency: completion-only, index-supported lookup.
ALTER TABLE public.execution_events
  ADD COLUMN IF NOT EXISTS step_id TEXT;

-- Backfill from data_json (stepId or step_id)
UPDATE public.execution_events
SET step_id = COALESCE(
  data_json->>'step_id',
  data_json->>'stepId'
)
WHERE kind IN ('plan_step_started', 'plan_step_completed', 'plan_step_simulated')
  AND step_id IS NULL
  AND ((data_json ? 'step_id') OR (data_json ? 'stepId'));

-- Index for idempotency: skip only when step is COMPLETED (not simulated)
CREATE INDEX IF NOT EXISTS idx_execution_events_run_step_completed
  ON public.execution_events (run_id, step_id)
  WHERE kind = 'plan_step_completed';
