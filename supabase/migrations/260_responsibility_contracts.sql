-- ExecutionOS V4 — Responsibility contracts. Goals and intents derived internally.

CREATE TYPE responsibility_scope_type AS ENUM ('life_area', 'subject', 'action_family');
CREATE TYPE responsibility_authority_level AS ENUM ('monitor', 'maintain', 'repair', 'optimize');
CREATE TYPE responsibility_escalation_mode AS ENUM ('none', 'notify', 'block');

CREATE TABLE IF NOT EXISTS responsibility_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  scope_type responsibility_scope_type NOT NULL,
  scope_hash TEXT NOT NULL,
  authority_level responsibility_authority_level NOT NULL DEFAULT 'monitor',
  auto_authority BOOLEAN NOT NULL DEFAULT false,
  escalation_mode responsibility_escalation_mode NOT NULL DEFAULT 'notify',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_responsibility_contracts_org ON responsibility_contracts(organization_id);
CREATE INDEX IF NOT EXISTS idx_responsibility_contracts_org_scope ON responsibility_contracts(organization_id, scope_hash);
CREATE INDEX IF NOT EXISTS idx_responsibility_contracts_active ON responsibility_contracts(active) WHERE active = true;

COMMENT ON TABLE responsibility_contracts IS 'V4: Persistent responsibility contracts. Goals/intents derived from these.';

ALTER TABLE responsibility_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_responsibility_contracts" ON responsibility_contracts FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_responsibility_contracts" ON responsibility_contracts FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
