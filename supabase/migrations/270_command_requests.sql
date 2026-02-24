-- ExecutionOS V5 — Command requests. Append-only. strict = no raw_text.

CREATE TYPE command_request_status AS ENUM (
  'received', 'planning', 'awaiting_approval', 'executing', 'completed', 'blocked', 'failed'
);
CREATE TYPE command_privacy_mode AS ENUM ('strict', 'standard');

CREATE TABLE IF NOT EXISTS command_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  device_id UUID NULL,
  text_hash TEXT NOT NULL,
  raw_text TEXT NULL,
  privacy_mode command_privacy_mode NOT NULL DEFAULT 'strict',
  status command_request_status NOT NULL DEFAULT 'received',
  proposed_plan_hash TEXT NULL,
  execution_event_id UUID NULL,
  intent_id UUID NULL REFERENCES intents(id) ON DELETE SET NULL,
  approval_id UUID NULL REFERENCES operator_approvals(id) ON DELETE SET NULL,
  explanation JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_command_requests_org_created ON command_requests(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_command_requests_text_hash ON command_requests(text_hash);

COMMENT ON TABLE command_requests IS 'V5: One-line command intake. strict = no raw_text.';

ALTER TABLE command_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_command_requests" ON command_requests FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_command_requests" ON command_requests FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
