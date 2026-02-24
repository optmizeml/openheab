-- ECONOMIC ENFORCEMENT LAYER (EEL)
-- Operational validity boundary: operations invalid/reversible/unsafe unless ExecutionOS validates.

-- ========== SECTION 1: OPERATION VALIDITY STATES ==========
CREATE TABLE IF NOT EXISTS operational_validity (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  subject_fingerprint TEXT NOT NULL,
  validity_state TEXT NOT NULL CHECK (validity_state IN ('valid', 'provisionally_valid', 'invalid', 'unknown', 'revoked')),
  validated_by_attestation_id TEXT,
  validated_confidence DECIMAL(3, 2) CHECK (validated_confidence >= 0 AND validated_confidence <= 1),
  consequence_mode TEXT NOT NULL DEFAULT 'none' CHECK (consequence_mode IN ('none', 'revert', 'flag', 'hold')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  last_checked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_operational_validity_org ON operational_validity(organization_id);
CREATE INDEX IF NOT EXISTS idx_operational_validity_state ON operational_validity(validity_state);
CREATE INDEX IF NOT EXISTS idx_operational_validity_expires ON operational_validity(expires_at) WHERE expires_at IS NOT NULL;

-- ========== SECTION 2: POST-TRANSACTION VIOLATIONS ==========
CREATE TABLE IF NOT EXISTS operational_violations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  performed_action TEXT NOT NULL,
  transaction_intent_id TEXT REFERENCES transaction_intents(id),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  estimated_cost DECIMAL(12, 2),
  recommended_resolution TEXT,
  auto_resolution_possible BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'remediating', 'resolved', 'escalated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operational_violations_system ON operational_violations(external_system);
CREATE INDEX IF NOT EXISTS idx_operational_violations_status ON operational_violations(status);

-- ========== SECTION 3: REMEDIATION STRATEGIES ==========
CREATE TABLE IF NOT EXISTS remediation_strategies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  workflow_name TEXT NOT NULL,
  reversal_action TEXT NOT NULL,
  compensation_required BOOLEAN NOT NULL DEFAULT false,
  escalation_after_hours INTEGER NOT NULL DEFAULT 24,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(subject_type, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_remediation_strategies_subject ON remediation_strategies(subject_type);

-- ========== SECTION 5: OPERATIONAL COST EVENTS ==========
CREATE TABLE IF NOT EXISTS operational_cost_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  external_system TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('violation', 'review_avoided', 'remediation_triggered', 'reversal_success')),
  prevented_cost DECIMAL(12, 2),
  incurred_cost DECIMAL(12, 2),
  violation_count INTEGER NOT NULL DEFAULT 0,
  review_time_saved_minutes INTEGER,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operational_cost_events_system ON operational_cost_events(external_system);
CREATE INDEX IF NOT EXISTS idx_operational_cost_events_timestamp ON operational_cost_events(timestamp);

-- RLS
ALTER TABLE operational_validity ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE remediation_strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_cost_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org operational_validity" ON operational_validity FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org operational_violations" ON operational_violations FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "System remediation_strategies" ON remediation_strategies FOR ALL USING (true);
CREATE POLICY "Org operational_cost_events" ON operational_cost_events FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

CREATE TRIGGER update_operational_validity_updated_at
  BEFORE UPDATE ON operational_validity FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_operational_violations_updated_at
  BEFORE UPDATE ON operational_violations FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_remediation_strategies_updated_at
  BEFORE UPDATE ON remediation_strategies FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
