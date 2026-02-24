/**
 * RELIANCE LAYER
 * 
 * External systems can require ExecutionOS attestations before accepting operational state changes
 */

-- Assertion Policies: Define when attestations are required
CREATE TABLE IF NOT EXISTS assertion_policies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  policy_type TEXT NOT NULL CHECK (policy_type IN ('inbound', 'outbound')),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'renewal', 'refund', 'ticket', 'commitment', 'guarantee')),
  requirement TEXT NOT NULL CHECK (requirement IN ('must_have_valid_attestation', 'must_have_recent_attestation', 'must_be_protocol_compliant')),
  validity_window_seconds INTEGER, -- For must_have_recent_attestation
  enforcement_mode TEXT NOT NULL DEFAULT 'block' CHECK (enforcement_mode IN ('block', 'warn', 'observe')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assertion_policies_org_id ON assertion_policies(organization_id);
CREATE INDEX IF NOT EXISTS idx_assertion_policies_active ON assertion_policies(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_assertion_policies_subject ON assertion_policies(subject_type, policy_type);

-- RLS Policies
ALTER TABLE assertion_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view policies"
  ON assertion_policies FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = assertion_policies.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage policies"
  ON assertion_policies FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = assertion_policies.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "System can manage policies"
  ON assertion_policies FOR ALL
  USING (true);

-- Reliance Tokens: Track issued tokens (for revocation)
CREATE TABLE IF NOT EXISTS reliance_tokens (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  audience TEXT NOT NULL, -- Vendor/system name
  token_hash TEXT NOT NULL UNIQUE, -- Hash of JWT token
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_tokens_org_id ON reliance_tokens(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_tokens_attestation ON reliance_tokens(attestation_id);
CREATE INDEX IF NOT EXISTS idx_reliance_tokens_hash ON reliance_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_reliance_tokens_expires ON reliance_tokens(expires_at) WHERE revoked_at IS NULL;

-- RLS Policies
ALTER TABLE reliance_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage tokens"
  ON reliance_tokens FOR ALL
  USING (true);

-- Reliance Challenges: Track challenges from external systems
CREATE TABLE IF NOT EXISTS reliance_challenges (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  challenger_system TEXT NOT NULL, -- Name of challenging system
  challenge_type TEXT NOT NULL CHECK (challenge_type IN ('prove_invoice', 'prove_renewal', 'prove_refund', 'prove_ticket', 'prove_commitment', 'prove_guarantee')),
  challenge_query JSONB NOT NULL, -- Query parameters (e.g., {"month": "2024-05", "vendor": "example.com"})
  attestation_id TEXT REFERENCES attestations(id) ON DELETE SET NULL,
  response_status TEXT CHECK (response_status IN ('found', 'not_found', 'expired', 'revoked')),
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_challenges_org_id ON reliance_challenges(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_challenges_status ON reliance_challenges(response_status) WHERE response_status IS NULL;

-- RLS Policies
ALTER TABLE reliance_challenges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage challenges"
  ON reliance_challenges FOR ALL
  USING (true);

-- Dependency Contracts: Systems declare their requirements
CREATE TABLE IF NOT EXISTS dependency_contracts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  required_attestation_types JSONB NOT NULL DEFAULT '[]', -- Array of subject types
  protocol_minimum_version TEXT, -- Minimum protocol version required
  revocation_handling_mode TEXT NOT NULL DEFAULT 'revert' CHECK (revocation_handling_mode IN ('revert', 'notify', 'ignore')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, system_name)
);

CREATE INDEX IF NOT EXISTS idx_dependency_contracts_org_id ON dependency_contracts(organization_id);
CREATE INDEX IF NOT EXISTS idx_dependency_contracts_active ON dependency_contracts(is_active) WHERE is_active = true;

-- RLS Policies
ALTER TABLE dependency_contracts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view contracts"
  ON dependency_contracts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = dependency_contracts.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage contracts"
  ON dependency_contracts FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = dependency_contracts.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "System can manage contracts"
  ON dependency_contracts FOR ALL
  USING (true);

-- Reliance Policy Checks: Track policy enforcement checks
CREATE TABLE IF NOT EXISTS reliance_policy_checks (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  policy_id TEXT NOT NULL REFERENCES assertion_policies(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_reference TEXT NOT NULL,
  check_result TEXT NOT NULL CHECK (check_result IN ('passed', 'failed', 'warned')),
  attestation_id TEXT REFERENCES attestations(id) ON DELETE SET NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_policy_checks_org_id ON reliance_policy_checks(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_policy_checks_subject ON reliance_policy_checks(subject_type, subject_reference);
CREATE INDEX IF NOT EXISTS idx_reliance_policy_checks_result ON reliance_policy_checks(check_result);

-- RLS Policies
ALTER TABLE reliance_policy_checks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage policy checks"
  ON reliance_policy_checks FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_assertion_policies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_assertion_policies_updated_at
  BEFORE UPDATE ON assertion_policies
  FOR EACH ROW
  EXECUTE FUNCTION update_assertion_policies_updated_at();

CREATE TRIGGER update_dependency_contracts_updated_at
  BEFORE UPDATE ON dependency_contracts
  FOR EACH ROW
  EXECUTE FUNCTION update_assertion_policies_updated_at();
