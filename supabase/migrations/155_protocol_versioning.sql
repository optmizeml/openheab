-- GOVERNANCE LOCK LAYER — Protocol Versioning
-- Prevents silent weakening of constitutional guarantees.

-- ========== PROTOCOL VERSIONS ==========
CREATE TABLE IF NOT EXISTS protocol_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL, -- Semver format
  constitutional_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  activated_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('proposed', 'pending_activation', 'active', 'superseded', 'rejected')),
  activation_delay_hours INTEGER NOT NULL DEFAULT 72,
  proposed_by TEXT,
  notes TEXT,
  UNIQUE(version)
);

CREATE INDEX IF NOT EXISTS idx_protocol_versions_status ON protocol_versions(status);
CREATE INDEX IF NOT EXISTS idx_protocol_versions_hash ON protocol_versions(constitutional_hash);
CREATE INDEX IF NOT EXISTS idx_protocol_versions_created ON protocol_versions(created_at DESC);

-- ========== CONSTITUTIONAL RULES ==========
CREATE TABLE IF NOT EXISTS constitutional_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_key TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  hash TEXT NOT NULL,
  protected BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_constitutional_rules_key ON constitutional_rules(rule_key);
CREATE INDEX IF NOT EXISTS idx_constitutional_rules_protected ON constitutional_rules(protected) WHERE protected = true;

-- Insert initial constitutional rules
INSERT INTO constitutional_rules (rule_key, description, hash, protected) VALUES
  ('finality_rules', 'Finality may only increase: soft → firm → irreversible. Never backwards.', '', true),
  ('reliance_rules', 'Reliance levels: soft → advisory, firm → safe_to_rely, irreversible + coverage → must_rely', '', true),
  ('assumption_rules', 'assumed_state = true only when irreversible settlement exists. Requires liability guarantee.', '', true),
  ('canonical_origin_rules', 'Shared operational facts require execution_event_id + finality ≥ firm', '', true),
  ('ledger_rules', 'Evidence ledger is append-only. Hash chain must be valid.', '', true),
  ('derived_state_rules', 'Derived states must match authoritative state. ExecutionOS corrects divergences.', '', true),
  ('skip_execution_rules', 'X-ExecutionOS-Skip-Execution: true means external systems must not execute', '', true),
  ('authority_stage_rules', 'Authority stages: advisory → blocking → native. Cannot skip stages.', '', true)
ON CONFLICT (rule_key) DO NOTHING;

-- ========== SYSTEM PROTOCOL STATE ==========
CREATE TABLE IF NOT EXISTS system_protocol_state (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  current_version_id UUID REFERENCES protocol_versions(id) ON DELETE SET NULL,
  mode TEXT NOT NULL DEFAULT 'normal' CHECK (mode IN ('normal', 'pending_upgrade', 'frozen')),
  last_checked TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT singleton CHECK (id = 'singleton')
);

-- Initialize singleton row
INSERT INTO system_protocol_state (id, current_version_id, mode, last_checked)
VALUES ('singleton', NULL, 'normal', NOW())
ON CONFLICT (id) DO NOTHING;

-- Trigger for updated_at
CREATE TRIGGER update_constitutional_rules_updated_at
  BEFORE UPDATE ON constitutional_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_autonomous_operator_updated_at();

-- RLS
ALTER TABLE protocol_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE constitutional_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_protocol_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System protocol_versions" ON protocol_versions FOR SELECT USING (true);
CREATE POLICY "System protocol_versions_manage" ON protocol_versions FOR ALL USING (true);
CREATE POLICY "System constitutional_rules" ON constitutional_rules FOR SELECT USING (true);
CREATE POLICY "System constitutional_rules_manage" ON constitutional_rules FOR ALL USING (true);
CREATE POLICY "System protocol_state" ON system_protocol_state FOR SELECT USING (true);
CREATE POLICY "System protocol_state_update" ON system_protocol_state FOR UPDATE USING (true);

-- ========== ADD VERSION_ID TO RECORDS ==========
-- Add version_id to settlement_records
ALTER TABLE settlement_records
  ADD COLUMN IF NOT EXISTS protocol_version_id UUID REFERENCES protocol_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_settlement_protocol_version ON settlement_records(protocol_version_id);

-- Add version_id to execution_events
ALTER TABLE execution_events
  ADD COLUMN IF NOT EXISTS protocol_version_id UUID REFERENCES protocol_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_execution_events_protocol_version ON execution_events(protocol_version_id);

-- Add version_id to evidence_ledger
ALTER TABLE evidence_ledger
  ADD COLUMN IF NOT EXISTS protocol_version_id UUID REFERENCES protocol_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_evidence_ledger_protocol_version ON evidence_ledger(protocol_version_id);
