-- ExecutionOS V5 — Operator sessions. Multi-step over time.

CREATE TYPE operator_session_status AS ENUM ('active', 'paused', 'completed', 'blocked', 'expired');

CREATE TABLE IF NOT EXISTS operator_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  status operator_session_status NOT NULL DEFAULT 'active',
  current_subject_hash TEXT NULL,
  last_command_request_id UUID NULL REFERENCES command_requests(id) ON DELETE SET NULL,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_sessions_org_status ON operator_sessions(organization_id, status);

COMMENT ON TABLE operator_sessions IS 'V5: Continue safely without user babysitting.';

ALTER TABLE operator_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_sessions" ON operator_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_operator_sessions" ON operator_sessions FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
