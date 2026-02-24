/**
 * ECOSYSTEM CONVERSION LAYER
 * 
 * Make third parties financially and operationally safer when depending on ExecutionOS attestations
 */

-- Counterparty Risk Profiles: Track risk reduction for counterparties
CREATE TABLE IF NOT EXISTS counterparty_risk_profiles (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL UNIQUE,
  historical_attestation_accuracy DECIMAL(5, 2) NOT NULL DEFAULT 100.0 CHECK (historical_attestation_accuracy >= 0 AND historical_attestation_accuracy <= 100),
  reversal_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.0 CHECK (reversal_rate >= 0 AND reversal_rate <= 100),
  incident_correlation_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.0 CHECK (incident_correlation_rate >= 0 AND incident_correlation_rate <= 100),
  reliability_tier TEXT NOT NULL DEFAULT 'unknown' CHECK (reliability_tier IN ('trusted', 'normal', 'unknown')),
  total_attestations_accepted INTEGER NOT NULL DEFAULT 0,
  successful_attestations INTEGER NOT NULL DEFAULT 0,
  reversed_attestations INTEGER NOT NULL DEFAULT 0,
  incidents_correlated INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_counterparty_risk_profiles_system_name ON counterparty_risk_profiles(system_name);
CREATE INDEX IF NOT EXISTS idx_counterparty_risk_profiles_tier ON counterparty_risk_profiles(reliability_tier);

-- RLS Policies
ALTER TABLE counterparty_risk_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view risk profiles"
  ON counterparty_risk_profiles FOR SELECT
  USING (true);

CREATE POLICY "System can manage risk profiles"
  ON counterparty_risk_profiles FOR ALL
  USING (true);

-- Conditional Decisions: Track vendor conditional acceptance decisions
CREATE TABLE IF NOT EXISTS conditional_decisions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  action_type TEXT NOT NULL,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  organization_fingerprint TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approve', 'review', 'reject')),
  confidence DECIMAL(3, 2) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  recommended_handling TEXT,
  risk_reduction_percentage DECIMAL(5, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conditional_decisions_org_id ON conditional_decisions(organization_id);
CREATE INDEX IF NOT EXISTS idx_conditional_decisions_system ON conditional_decisions(system_name);
CREATE INDEX IF NOT EXISTS idx_conditional_decisions_attestation ON conditional_decisions(attestation_id);

-- RLS Policies
ALTER TABLE conditional_decisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage decisions"
  ON conditional_decisions FOR ALL
  USING (true);

-- Remediation Flows: Track remediation workflows for failed verified actions
CREATE TABLE IF NOT EXISTS remediation_flows (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  counterparty_system TEXT NOT NULL,
  contradiction_detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  contradiction_reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'detected' CHECK (status IN ('detected', 'notified', 'correcting', 'corrected', 'failed')),
  corrected_attestation_id TEXT REFERENCES attestations(id) ON DELETE SET NULL,
  reversal_steps JSONB DEFAULT '[]',
  notified_at TIMESTAMPTZ,
  corrected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_remediation_flows_org_id ON remediation_flows(organization_id);
CREATE INDEX IF NOT EXISTS idx_remediation_flows_status ON remediation_flows(status) WHERE status IN ('detected', 'notified', 'correcting');
CREATE INDEX IF NOT EXISTS idx_remediation_flows_attestation ON remediation_flows(attestation_id);

-- RLS Policies
ALTER TABLE remediation_flows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage remediation flows"
  ON remediation_flows FOR ALL
  USING (true);

-- Organization Trust Tiers: Track organization reliability scores
CREATE TABLE IF NOT EXISTS organization_trust_tiers (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE UNIQUE,
  reliability_score DECIMAL(5, 2) NOT NULL DEFAULT 50.0 CHECK (reliability_score >= 0 AND reliability_score <= 100),
  trust_tier TEXT NOT NULL DEFAULT 'unknown' CHECK (trust_tier IN ('trusted', 'normal', 'unknown', 'flagged')),
  revoked_attestations_count INTEGER NOT NULL DEFAULT 0,
  successful_guarantees_count INTEGER NOT NULL DEFAULT 0,
  remediation_speed_hours DECIMAL(10, 2), -- Average hours to resolve remediation
  policy_compliance_score DECIMAL(5, 2) NOT NULL DEFAULT 100.0 CHECK (policy_compliance_score >= 0 AND policy_compliance_score <= 100),
  total_attestations INTEGER NOT NULL DEFAULT 0,
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_trust_tiers_org_id ON organization_trust_tiers(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_trust_tiers_tier ON organization_trust_tiers(trust_tier);
CREATE INDEX IF NOT EXISTS idx_org_trust_tiers_score ON organization_trust_tiers(reliability_score DESC);

-- RLS Policies
ALTER TABLE organization_trust_tiers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view trust tiers"
  ON organization_trust_tiers FOR SELECT
  USING (true);

CREATE POLICY "System can manage trust tiers"
  ON organization_trust_tiers FOR ALL
  USING (true);

-- Attestation Outcomes: Track outcomes of accepted attestations
CREATE TABLE IF NOT EXISTS attestation_outcomes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  counterparty_system TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  outcome TEXT CHECK (outcome IN ('successful', 'reversed', 'incident_correlated')),
  outcome_recorded_at TIMESTAMPTZ,
  remediation_flow_id TEXT REFERENCES remediation_flows(id) ON DELETE SET NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attestation_outcomes_attestation ON attestation_outcomes(attestation_id);
CREATE INDEX IF NOT EXISTS idx_attestation_outcomes_system ON attestation_outcomes(counterparty_system);
CREATE INDEX IF NOT EXISTS idx_attestation_outcomes_outcome ON attestation_outcomes(outcome);

-- RLS Policies
ALTER TABLE attestation_outcomes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage outcomes"
  ON attestation_outcomes FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_counterparty_risk_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_counterparty_risk_profiles_updated_at
  BEFORE UPDATE ON counterparty_risk_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_risk_profiles_updated_at();

CREATE TRIGGER update_remediation_flows_updated_at
  BEFORE UPDATE ON remediation_flows
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_risk_profiles_updated_at();

CREATE TRIGGER update_org_trust_tiers_updated_at
  BEFORE UPDATE ON organization_trust_tiers
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_risk_profiles_updated_at();
