-- V8 — Execution Metrics Table
-- Observability layer

CREATE TABLE IF NOT EXISTS execution_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id TEXT,
  org_id_hash TEXT NOT NULL,
  plane TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  success BOOLEAN NOT NULL,
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_metrics_org_hash ON execution_metrics(org_id_hash);
CREATE INDEX idx_execution_metrics_plane ON execution_metrics(plane);
CREATE INDEX idx_execution_metrics_created_at ON execution_metrics(created_at DESC);
CREATE INDEX idx_execution_metrics_success ON execution_metrics(success);

COMMENT ON TABLE execution_metrics IS 'V8 execution observability metrics (org_id_hash only, no PII)';
