-- ECONOMIC LOCK-IN LAYER (ELIL) — Authoritative State Model
-- ExecutionOS maintains canonical "state of reality" other systems depend on.

-- ========== SECTION 1: AUTHORITATIVE STATE MODEL ==========
CREATE TABLE IF NOT EXISTS authoritative_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  subject_fingerprint TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('valid', 'invalid', 'pending', 'unknown', 'revoked')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  verification_basis_json JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_authoritative_states_org ON authoritative_states(organization_id);
CREATE INDEX IF NOT EXISTS idx_authoritative_states_subject ON authoritative_states(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_authoritative_states_state ON authoritative_states(state);
CREATE INDEX IF NOT EXISTS idx_authoritative_states_expires ON authoritative_states(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS state_dependencies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  dependent_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  minimum_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.8 CHECK (minimum_confidence >= 0 AND minimum_confidence <= 1),
  required_state TEXT NOT NULL CHECK (required_state IN ('valid', 'invalid', 'pending', 'unknown', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_state_dependencies_system ON state_dependencies(dependent_system);
CREATE INDEX IF NOT EXISTS idx_state_dependencies_subject ON state_dependencies(subject_type);

-- ========== SECTION 3: PRE-TRANSACTION GUARD ==========
CREATE TABLE IF NOT EXISTS transaction_intents (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  external_system TEXT NOT NULL,
  intended_action TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decision TEXT CHECK (decision IN ('allow', 'deny', 'review')),
  decision_at TIMESTAMPTZ,
  risk_level TEXT,
  reason_code TEXT,
  confidence DECIMAL(3, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transaction_intents_system ON transaction_intents(external_system);
CREATE INDEX IF NOT EXISTS idx_transaction_intents_subject ON transaction_intents(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_transaction_intents_requested ON transaction_intents(requested_at);

-- ========== SECTION 4: STATE SUBSCRIPTIONS ==========
CREATE TABLE IF NOT EXISTS external_subscriptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  callback_url TEXT NOT NULL,
  minimum_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.7 CHECK (minimum_confidence >= 0 AND minimum_confidence <= 1),
  secret_hash TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_external_subscriptions_subject ON external_subscriptions(subject_type);
CREATE INDEX IF NOT EXISTS idx_external_subscriptions_active ON external_subscriptions(active) WHERE active = true;

-- ========== SECTION 5: DISPUTE PROTECTION ==========
CREATE TABLE IF NOT EXISTS dispute_resolution_cases (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  transaction_intent_id TEXT REFERENCES transaction_intents(id),
  authoritative_state_id TEXT REFERENCES authoritative_states(id),
  original_decision TEXT NOT NULL,
  contradiction_reason TEXT NOT NULL,
  remediation_steps JSONB DEFAULT '[]',
  liability_status TEXT CHECK (liability_status IN ('open', 'acknowledged', 'resolved', 'escalated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispute_resolution_org ON dispute_resolution_cases(organization_id);
CREATE INDEX IF NOT EXISTS idx_dispute_resolution_status ON dispute_resolution_cases(liability_status);

-- RLS
ALTER TABLE authoritative_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE state_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispute_resolution_cases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org authoritative_states" ON authoritative_states FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "System state_dependencies" ON state_dependencies FOR ALL USING (true);
CREATE POLICY "System transaction_intents" ON transaction_intents FOR ALL USING (true);
CREATE POLICY "System external_subscriptions" ON external_subscriptions FOR ALL USING (true);
CREATE POLICY "Org dispute_resolution" ON dispute_resolution_cases FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Triggers
CREATE TRIGGER update_authoritative_states_updated_at
  BEFORE UPDATE ON authoritative_states FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_state_dependencies_updated_at
  BEFORE UPDATE ON state_dependencies FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_external_subscriptions_updated_at
  BEFORE UPDATE ON external_subscriptions FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_dispute_resolution_updated_at
  BEFORE UPDATE ON dispute_resolution_cases FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
