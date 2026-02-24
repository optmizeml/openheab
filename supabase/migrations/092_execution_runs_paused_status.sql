-- Allow 'paused' and 'queued' on execution_runs for Needs-you + STOP ALL + resume flow
ALTER TABLE public.execution_runs
  DROP CONSTRAINT IF EXISTS execution_runs_status_check;

ALTER TABLE public.execution_runs
  ADD CONSTRAINT execution_runs_status_check
  CHECK (status IN ('queued', 'running', 'paused', 'completed', 'failed', 'canceled'));

COMMENT ON COLUMN public.execution_runs.status IS 'queued|running|paused|completed|failed|canceled - paused = needs user (CAPTCHA/2FA) or STOP ALL';
