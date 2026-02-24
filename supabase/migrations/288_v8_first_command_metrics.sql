-- V8 — First Command Metrics Table
-- Track first command success rate

CREATE TABLE IF NOT EXISTS first_command_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  success BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_first_command_metrics_org_hash ON first_command_metrics(org_id_hash);
CREATE INDEX idx_first_command_metrics_created_at ON first_command_metrics(created_at DESC);
CREATE INDEX idx_first_command_metrics_success ON first_command_metrics(success);

COMMENT ON TABLE first_command_metrics IS 'V8 first command success tracking (org_id_hash only, no PII)';
