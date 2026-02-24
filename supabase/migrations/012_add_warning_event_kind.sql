-- Add 'warning' event kind to execution_events
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN ('action', 'result', 'error', 'metric', 'info', 'warning'));
