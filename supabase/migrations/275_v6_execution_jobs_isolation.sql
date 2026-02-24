-- V6 — Execution Jobs Isolation with Subject Hash
-- Only 1 running job per subject_hash
-- Concurrency limits by tier
-- Failed >3 attempts → dead_letter

CREATE TABLE IF NOT EXISTS execution_jobs_v6 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'dead_letter')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  execution_event_id TEXT,
  plane_type TEXT,
  action_family TEXT,
  CONSTRAINT unique_running_per_subject UNIQUE (subject_hash, status) WHERE status = 'running'
);

CREATE INDEX idx_execution_jobs_v6_org_id ON execution_jobs_v6(organization_id);
CREATE INDEX idx_execution_jobs_v6_subject_hash ON execution_jobs_v6(subject_hash);
CREATE INDEX idx_execution_jobs_v6_status ON execution_jobs_v6(status);
CREATE INDEX idx_execution_jobs_v6_created_at ON execution_jobs_v6(created_at DESC);

-- Dead letter table
CREATE TABLE IF NOT EXISTS execution_dead_letters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT NOT NULL,
  execution_job_id UUID REFERENCES execution_jobs_v6(id),
  attempt_count INTEGER NOT NULL,
  last_error_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  execution_event_id TEXT,
  plane_type TEXT,
  action_family TEXT
);

CREATE INDEX idx_execution_dead_letters_org_id ON execution_dead_letters(organization_id);
CREATE INDEX idx_execution_dead_letters_subject_hash ON execution_dead_letters(subject_hash);
CREATE INDEX idx_execution_dead_letters_created_at ON execution_dead_letters(created_at DESC);

-- Execution metrics table (org_id_hash only, no PII)
CREATE TABLE IF NOT EXISTS execution_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  execution_duration_ms INTEGER NOT NULL,
  plane_type TEXT NOT NULL,
  success BOOLEAN NOT NULL,
  timeout BOOLEAN NOT NULL DEFAULT false,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_metrics_org_hash ON execution_metrics(org_id_hash);
CREATE INDEX idx_execution_metrics_created_at ON execution_metrics(created_at DESC);
CREATE INDEX idx_execution_metrics_plane_type ON execution_metrics(plane_type);

COMMENT ON TABLE execution_jobs_v6 IS 'V6 execution jobs with subject_hash isolation and concurrency limits';
COMMENT ON TABLE execution_dead_letters IS 'Failed executions moved to dead letter after >3 attempts';
COMMENT ON TABLE execution_metrics IS 'Execution observability metrics (org_id_hash only, no PII)';
