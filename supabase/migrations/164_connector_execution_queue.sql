-- ZERO-TOUCH CONNECTORS — Guaranteed finish: execution queue for retries (re-runnable)

CREATE TABLE IF NOT EXISTS connector_execution_queue (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  execution_event_id TEXT NULL,
  action_key TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN (
      'queued', 'running', 'succeeded', 'failed',
      'blocked_needs_reauth', 'blocked_guardian', 'skipped_by_contract'
    )),
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 12,
  next_retry_at TIMESTAMPTZ NULL,
  last_error_code TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (connection_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_status_retry
  ON connector_execution_queue(status, next_retry_at)
  WHERE status = 'queued' AND next_retry_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_connection
  ON connector_execution_queue(connection_id);

CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_next_retry
  ON connector_execution_queue(next_retry_at)
  WHERE status = 'queued';

ALTER TABLE connector_execution_queue ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_execution_queue" ON connector_execution_queue;
CREATE POLICY "Service role only connector_execution_queue"
  ON connector_execution_queue FOR ALL TO service_role USING (true) WITH CHECK (true);
