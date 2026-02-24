-- Execution Reliability Contract (ERC): Cross-plane idempotency key claiming
-- Prevents duplicate execution across connectors, sidecar, runtime_node, autopilot

CREATE TABLE IF NOT EXISTS execution_idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('connectors', 'sidecar', 'runtime_node', 'autopilot')),
  status TEXT NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed', 'completed', 'failed')),
  run_id TEXT NULL, -- References execution_runs(id) when available
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_execution_idempotency_keys_org_key
  ON execution_idempotency_keys(organization_id, idempotency_key);

CREATE INDEX IF NOT EXISTS idx_execution_idempotency_keys_status
  ON execution_idempotency_keys(status) WHERE status = 'claimed';

CREATE INDEX IF NOT EXISTS idx_execution_idempotency_keys_run_id
  ON execution_idempotency_keys(run_id) WHERE run_id IS NOT NULL;

-- Cleanup old completed/failed keys (older than 7 days)
CREATE INDEX IF NOT EXISTS idx_execution_idempotency_keys_cleanup
  ON execution_idempotency_keys(last_seen_at)
  WHERE status IN ('completed', 'failed');

COMMENT ON TABLE execution_idempotency_keys IS 'Cross-plane idempotency key claiming for Execution Reliability Contract (ERC). Prevents duplicate execution across all planes.';
COMMENT ON COLUMN execution_idempotency_keys.idempotency_key IS '32-character hex idempotency key from buildExecutionIdempotencyKey';
COMMENT ON COLUMN execution_idempotency_keys.source IS 'Which plane claimed this key (connectors, sidecar, runtime_node, autopilot)';
COMMENT ON COLUMN execution_idempotency_keys.status IS 'claimed: work enqueued, completed: execution succeeded, failed: execution failed';
COMMENT ON COLUMN execution_idempotency_keys.run_id IS 'References execution_runs(id) when execution starts';

ALTER TABLE execution_idempotency_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role execution_idempotency_keys" ON execution_idempotency_keys;
CREATE POLICY "Service role execution_idempotency_keys"
  ON execution_idempotency_keys FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Add request_idempotency_key column to connector_execution_queue for correlation
ALTER TABLE connector_execution_queue
  ADD COLUMN IF NOT EXISTS request_idempotency_key TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_request_idempotency
  ON connector_execution_queue(request_idempotency_key)
  WHERE request_idempotency_key IS NOT NULL;

COMMENT ON COLUMN connector_execution_queue.request_idempotency_key IS 'Cross-plane idempotency key for correlation with execution_idempotency_keys';

-- Add request_idempotency_key column to sidecar_plan_requests for correlation
ALTER TABLE sidecar_plan_requests
  ADD COLUMN IF NOT EXISTS request_idempotency_key TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_sidecar_plan_requests_request_idempotency
  ON sidecar_plan_requests(request_idempotency_key)
  WHERE request_idempotency_key IS NOT NULL;

COMMENT ON COLUMN sidecar_plan_requests.request_idempotency_key IS 'Cross-plane idempotency key for correlation with execution_idempotency_keys';

-- Add request_idempotency_key column to execution_runs for correlation (if not exists)
ALTER TABLE execution_runs
  ADD COLUMN IF NOT EXISTS request_idempotency_key TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_execution_runs_request_idempotency
  ON execution_runs(request_idempotency_key)
  WHERE request_idempotency_key IS NOT NULL;

COMMENT ON COLUMN execution_runs.request_idempotency_key IS 'Cross-plane idempotency key for correlation with execution_idempotency_keys';
