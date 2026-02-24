-- TRANSACTION GATE MODE — Short-lived execution authorization tokens
-- External systems require a valid token before executing high-risk workflows.

CREATE TABLE IF NOT EXISTS execution_authorizations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  intended_action TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('allow', 'deny', 'review')),
  confidence NUMERIC CHECK (confidence >= 0 AND confidence <= 1),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  token_hash TEXT NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT false,
  reason_code TEXT,
  verification_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_execution_authorizations_token_hash ON execution_authorizations(token_hash);
CREATE INDEX IF NOT EXISTS idx_execution_authorizations_org_subject ON execution_authorizations(organization_id, subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_execution_authorizations_expires ON execution_authorizations(expires_at) WHERE revoked = false;

ALTER TABLE execution_authorizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "System execution_authorizations" ON execution_authorizations FOR ALL USING (true);
