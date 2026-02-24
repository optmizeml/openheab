-- Execution reliability: result envelope, detail_json, result_json, plan statuses, last_block_reason, resume_hint

-- connector_execution_queue: store final result envelope detail (PII-safe)
ALTER TABLE connector_execution_queue
  ADD COLUMN IF NOT EXISTS detail_json JSONB DEFAULT '{}'::JSONB;

-- sidecar_observed_states: store execution result envelope
ALTER TABLE sidecar_observed_states
  ADD COLUMN IF NOT EXISTS result_json JSONB DEFAULT '{}'::JSONB;

-- sidecar_plan_requests: allow manual_login_required and skipped_by_contract statuses
ALTER TABLE sidecar_plan_requests DROP CONSTRAINT IF EXISTS sidecar_plan_requests_status_check;
ALTER TABLE sidecar_plan_requests
  ADD CONSTRAINT sidecar_plan_requests_status_check
  CHECK (status IN (
    'pending', 'running', 'completed', 'failed', 'cancelled',
    'manual_login_required', 'skipped_by_contract'
  ));

-- sidecar_plan_requests: resume hint for manual login flow
ALTER TABLE sidecar_plan_requests
  ADD COLUMN IF NOT EXISTS resume_hint_json JSONB DEFAULT NULL;

-- org_connections: last block reason for UI (e.g. needs_reauth instruction)
ALTER TABLE org_connections
  ADD COLUMN IF NOT EXISTS last_block_reason TEXT DEFAULT NULL;
