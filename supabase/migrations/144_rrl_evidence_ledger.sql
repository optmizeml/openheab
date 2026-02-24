-- REGULATORY RECOGNITION LAYER (RRL)
-- Immutable evidence ledger, compliance mappings. Audit-grade proof.

-- ========== SECTION 1: IMMUTABLE EVIDENCE LEDGER ==========
CREATE TABLE IF NOT EXISTS evidence_ledger (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  record_type TEXT NOT NULL CHECK (record_type IN ('execution', 'verification', 'attestation', 'coverage', 'claim')),
  reference_id TEXT NOT NULL,
  record_hash TEXT NOT NULL,
  previous_hash TEXT,
  merkle_root TEXT,
  payload_json JSONB DEFAULT '{}',
  signature TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_ledger_org ON evidence_ledger(organization_id);
CREATE INDEX IF NOT EXISTS idx_evidence_ledger_type ON evidence_ledger(record_type);
CREATE INDEX IF NOT EXISTS idx_evidence_ledger_created ON evidence_ledger(created_at);
CREATE INDEX IF NOT EXISTS idx_evidence_ledger_reference ON evidence_ledger(reference_id);

-- ========== SECTION 4: COMPLIANCE MAPPING ==========
CREATE TABLE IF NOT EXISTS compliance_mappings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  framework TEXT NOT NULL CHECK (framework IN ('SOC2', 'ISO27001', 'PCI', 'internal_controls')),
  control_id TEXT NOT NULL,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('execution', 'verification', 'attestation', 'coverage', 'claim')),
  mapping_description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(framework, control_id, evidence_type)
);

CREATE INDEX IF NOT EXISTS idx_compliance_mappings_framework ON compliance_mappings(framework);
CREATE INDEX IF NOT EXISTS idx_compliance_mappings_evidence ON compliance_mappings(evidence_type);

-- RLS
ALTER TABLE evidence_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_mappings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org evidence_ledger" ON evidence_ledger FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "System compliance_mappings" ON compliance_mappings FOR SELECT USING (true);
CREATE POLICY "System compliance_mappings_manage" ON compliance_mappings FOR ALL USING (true);

-- Trigger for compliance_mappings updated_at
CREATE TRIGGER update_compliance_mappings_updated_at
  BEFORE UPDATE ON compliance_mappings FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

-- ========== APPEND-ONLY ENFORCEMENT ==========
-- Evidence ledger is immutable - prevent UPDATE and DELETE operations
CREATE OR REPLACE FUNCTION prevent_evidence_ledger_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Evidence ledger is append-only. UPDATE and DELETE operations are not allowed.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prevent_evidence_ledger_update
  BEFORE UPDATE ON evidence_ledger
  FOR EACH ROW EXECUTE FUNCTION prevent_evidence_ledger_modification();

CREATE TRIGGER prevent_evidence_ledger_delete
  BEFORE DELETE ON evidence_ledger
  FOR EACH ROW EXECUTE FUNCTION prevent_evidence_ledger_modification();

-- Example compliance mappings (link ledger evidence types to controls)
INSERT INTO compliance_mappings (framework, control_id, evidence_type, mapping_description) VALUES
  ('SOC2', 'CC7.2', 'execution', 'Change management: subscription cancellation and other delegated executions as change evidence'),
  ('SOC2', 'CC7.2', 'verification', 'Authoritative state changes as verification of change outcomes'),
  ('SOC2', 'CC6.1', 'attestation', 'Attestations as logical access evidence'),
  ('internal_controls', 'execution_trail', 'execution', 'Delegated execution ledger entries'),
  ('internal_controls', 'coverage_audit', 'coverage', 'Covered execution records for liability audit'),
  ('internal_controls', 'claim_trail', 'claim', 'Liability claim records')
ON CONFLICT (framework, control_id, evidence_type) DO NOTHING;
