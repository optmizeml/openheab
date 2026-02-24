-- V6 — Execution Token Single-Use Enforcement
-- execution_token must be single-use

CREATE TABLE IF NOT EXISTS execution_tokens_used (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_token TEXT NOT NULL UNIQUE,
  execution_event_id TEXT,
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_tokens_used_token ON execution_tokens_used(execution_token);
CREATE INDEX idx_execution_tokens_used_event_id ON execution_tokens_used(execution_event_id);

COMMENT ON TABLE execution_tokens_used IS 'V6 single-use execution token tracking';
