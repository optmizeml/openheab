-- ExecutionOS V4 — Agent execution tokens. Short-lived; no secrets.

CREATE TABLE IF NOT EXISTS agent_execution_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  proposed_action_key TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes')
);

CREATE INDEX IF NOT EXISTS idx_agent_execution_tokens_expires ON agent_execution_tokens(expires_at);

COMMENT ON TABLE agent_execution_tokens IS 'V4: Short-lived tokens for agent execute-with-verification. No secrets.';

ALTER TABLE agent_execution_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_agent_execution_tokens" ON agent_execution_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);
