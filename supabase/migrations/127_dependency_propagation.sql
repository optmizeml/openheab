/**
 * DEPENDENCY PROPAGATION LAYER
 *
 * Make software systems safer, faster, cheaper when they require ExecutionOS verification.
 */

-- Verified Workflows: Systems declare workflows that REQUIRE verification
CREATE TABLE IF NOT EXISTS verified_workflows (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  required_attestation_types TEXT[] NOT NULL DEFAULT '{}',
  minimum_trust_tier TEXT NOT NULL DEFAULT 'unknown' CHECK (minimum_trust_tier IN ('trusted', 'normal', 'unknown')),
  behavior_without_verification TEXT NOT NULL DEFAULT 'manual_review' CHECK (behavior_without_verification IN ('manual_review', 'delay', 'reject')),
  industry_mode TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_verified_workflows_system ON verified_workflows(system_name);
CREATE INDEX IF NOT EXISTS idx_verified_workflows_workflow ON verified_workflows(system_name, workflow_name);

ALTER TABLE verified_workflows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view verified workflows" ON verified_workflows FOR SELECT USING (true);
CREATE POLICY "System can manage verified workflows" ON verified_workflows FOR ALL USING (true);

-- Fallback cost metrics: Historical data for cost simulation
CREATE TABLE IF NOT EXISTS fallback_cost_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  expected_manual_handling_minutes DECIMAL(10, 2) NOT NULL DEFAULT 0,
  historical_dispute_probability DECIMAL(5, 4) NOT NULL DEFAULT 0,
  operational_delay_hours DECIMAL(10, 2) NOT NULL DEFAULT 0,
  error_likelihood DECIMAL(5, 4) NOT NULL DEFAULT 0,
  sample_count INTEGER NOT NULL DEFAULT 0,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_fallback_cost_metrics_lookup ON fallback_cost_metrics(system_name, workflow_name);

ALTER TABLE fallback_cost_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view fallback cost metrics" ON fallback_cost_metrics FOR SELECT USING (true);
CREATE POLICY "System can manage fallback cost metrics" ON fallback_cost_metrics FOR ALL USING (true);

-- Reliance chains: Downstream propagation of verification
CREATE TABLE IF NOT EXISTS reliance_chains (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  root_attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  chain_depth INTEGER NOT NULL DEFAULT 1 CHECK (chain_depth >= 1),
  upstream_verification_proof JSONB NOT NULL DEFAULT '{}',
  inherited_confidence DECIMAL(3, 2) NOT NULL CHECK (inherited_confidence >= 0 AND inherited_confidence <= 1),
  downstream_system TEXT NOT NULL,
  downstream_workflow TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_chains_root ON reliance_chains(root_attestation_id);
CREATE INDEX IF NOT EXISTS idx_reliance_chains_downstream ON reliance_chains(downstream_system);

ALTER TABLE reliance_chains ENABLE ROW LEVEL SECURITY;
CREATE POLICY "System can manage reliance chains" ON reliance_chains FOR ALL USING (true);

-- Attestation reliance counts: For network trust boost (multiple systems relying on same attestation)
CREATE TABLE IF NOT EXISTS attestation_reliance_counts (
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  workflow_name TEXT,
  relied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (attestation_id, system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_attestation_reliance_counts_attestation ON attestation_reliance_counts(attestation_id);

-- Industry modes: Vertical-specific verification standards
CREATE TABLE IF NOT EXISTS industry_modes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  mode_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  required_guarantees TEXT[] NOT NULL DEFAULT '{}',
  acceptable_risk_threshold DECIMAL(5, 2) NOT NULL DEFAULT 10.0,
  required_attestation_types TEXT[] NOT NULL DEFAULT '{}',
  config_json JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_industry_modes_key ON industry_modes(mode_key);

ALTER TABLE industry_modes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view industry modes" ON industry_modes FOR SELECT USING (true);
CREATE POLICY "System can manage industry modes" ON industry_modes FOR ALL USING (true);

-- Default industry modes
INSERT INTO industry_modes (mode_key, name, required_guarantees, acceptable_risk_threshold, required_attestation_types, config_json)
VALUES
  ('accounting_mode', 'Accounting & Finance', ARRAY['invoice_collection', 'audit_trail'], 5.0, ARRAY['invoice', 'commitment'], '{"audit_retention_days": 2555}'::jsonb),
  ('procurement_mode', 'Procurement', ARRAY['invoice_collection', 'vendor_commitment'], 10.0, ARRAY['invoice', 'commitment', 'renewal'], '{}'::jsonb),
  ('subscription_mode', 'Subscriptions', ARRAY['renewal_control', 'waste_prevention'], 10.0, ARRAY['renewal', 'guarantee'], '{}'::jsonb),
  ('compliance_mode', 'Compliance', ARRAY['audit_trail', 'evidence_retention'], 2.0, ARRAY['commitment', 'guarantee'], '{"evidence_required": true}'::jsonb)
ON CONFLICT (mode_key) DO NOTHING;

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_dependency_propagation_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_verified_workflows_updated_at
  BEFORE UPDATE ON verified_workflows
  FOR EACH ROW EXECUTE FUNCTION update_dependency_propagation_updated_at();

CREATE TRIGGER update_industry_modes_updated_at
  BEFORE UPDATE ON industry_modes
  FOR EACH ROW EXECUTE FUNCTION update_dependency_propagation_updated_at();
