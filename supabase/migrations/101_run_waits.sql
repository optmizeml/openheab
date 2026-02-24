-- Run waits: track runs paused waiting on a connector so OAuth callback can resume.
-- Used to make "connectors not resuming run" impossible.

CREATE TABLE IF NOT EXISTS run_waits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES execution_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  wait_reason TEXT NOT NULL DEFAULT 'AUTHENTICATION',
  connector_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_run_waits_user_connector_created
  ON run_waits (user_id, connector_id, created_at DESC);

COMMENT ON TABLE run_waits IS 'Runs paused waiting on connector OAuth; used by auth callbacks to resume.';
