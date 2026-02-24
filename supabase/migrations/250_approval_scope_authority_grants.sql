-- ExecutionOS v3.3 — Approval scope (single_step | action_family | intent | life_area) and authority grants.

CREATE TYPE operator_approval_scope AS ENUM ('single_step', 'action_family', 'intent', 'life_area');

ALTER TABLE operator_approvals
  ADD COLUMN IF NOT EXISTS approval_scope operator_approval_scope NOT NULL DEFAULT 'single_step';

CREATE TABLE IF NOT EXISTS operator_authority_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT,
  action_family TEXT NOT NULL,
  scope_level TEXT NOT NULL CHECK (scope_level IN ('intent', 'life_area')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_authority_grants_org ON operator_authority_grants(organization_id);
CREATE INDEX IF NOT EXISTS idx_operator_authority_grants_subject ON operator_authority_grants(organization_id, subject_hash, action_family);
CREATE INDEX IF NOT EXISTS idx_operator_authority_grants_family ON operator_authority_grants(organization_id, action_family);

COMMENT ON COLUMN operator_approvals.approval_scope IS 'v3.3: single_step (default) | action_family | intent | life_area.';
COMMENT ON TABLE operator_authority_grants IS 'v3.3: Stored grants so operator loop skips creating repeat approvals for same action_family.';

ALTER TABLE operator_authority_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_authority_grants" ON operator_authority_grants
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_operator_authority_grants" ON operator_authority_grants
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

-- Reauth handoff: one-time code for mobile → desktop continue
CREATE TABLE IF NOT EXISTS operator_handoff_codes (
  code TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  redirect_url TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '15 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_operator_handoff_expires ON operator_handoff_codes(expires_at);
ALTER TABLE operator_handoff_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_handoff" ON operator_handoff_codes FOR ALL TO service_role USING (true) WITH CHECK (true);
