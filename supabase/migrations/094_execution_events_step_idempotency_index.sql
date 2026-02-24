-- Step idempotency: fast lookup by run_id + kind for plan_step_completed / plan_step_simulated
-- Used before executing a step to avoid duplicate side effects (runId + stepId check in app)
CREATE INDEX IF NOT EXISTS idx_execution_events_run_kind_step
  ON public.execution_events (run_id, kind)
  WHERE kind IN ('plan_step_completed', 'plan_step_simulated');
