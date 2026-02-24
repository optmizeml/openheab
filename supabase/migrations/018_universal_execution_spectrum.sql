-- Universal Execution Spectrum
-- Add new execution modes and event kinds

-- Update execution_events kind constraint to include new event types
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN (
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed',
    'deliverable_created',
    'upgrade_required', 'rate_limited', 'cap_reached',
    'leads_imported', 'leads_deduped', 'lead_search_started', 'lead_found', 'leads_sourced',
    'step_paused', 'assisted_execute_ready', 'browser_operator_ready'
  ));
