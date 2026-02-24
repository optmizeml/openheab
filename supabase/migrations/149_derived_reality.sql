-- DERIVED REALITY LAYER — System-of-Reality
-- ExecutionOS becomes the source from which other systems derive their own database state.

-- ========== SECTION 1: AUTHORITATIVE MIRROR STATE ==========
CREATE TABLE IF NOT EXISTS derived_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  derived_state TEXT NOT NULL, -- ticket_closed, invoice_paid, access_revoked, subscription_cancelled, refund_completed
  authoritative_state_id TEXT NOT NULL REFERENCES authoritative_states(id) ON DELETE CASCADE,
  settlement_id TEXT REFERENCES settlement_records(id) ON DELETE SET NULL,
  finality_level TEXT NOT NULL CHECK (finality_level IN ('soft', 'firm', 'irreversible')),
  assumed_state BOOLEAN NOT NULL DEFAULT false,
  authority_stage TEXT NOT NULL DEFAULT 'advisory' CHECK (authority_stage IN ('advisory', 'blocking', 'native')),
  authoritative_proof JSONB NOT NULL DEFAULT '{}',
  confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  origin TEXT NOT NULL DEFAULT 'observed' CHECK (origin IN ('observed', 'inferred', 'enforced', 'settled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, subject_type, subject_fingerprint, derived_state)
);

CREATE INDEX IF NOT EXISTS idx_derived_states_org ON derived_states(organization_id);
CREATE INDEX IF NOT EXISTS idx_derived_states_system ON derived_states(external_system, subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_derived_states_authoritative ON derived_states(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_derived_states_settlement ON derived_states(settlement_id);
CREATE INDEX IF NOT EXISTS idx_derived_states_finality ON derived_states(finality_level) WHERE finality_level = 'irreversible';
CREATE INDEX IF NOT EXISTS idx_derived_states_origin ON derived_states(origin);

ALTER TABLE derived_states ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org derived_states" ON derived_states FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 2: STATE SUBSCRIPTION CHANNEL ==========
CREATE TABLE IF NOT EXISTS state_subscriptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  connection_id TEXT NOT NULL UNIQUE, -- SSE/WebSocket connection identifier
  subscription_filters JSONB NOT NULL DEFAULT '{}', -- { subject_types: [], states: [], finality_levels: [] }
  active BOOLEAN NOT NULL DEFAULT true,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE(organization_id, external_system, connection_id)
);

CREATE INDEX IF NOT EXISTS idx_state_subscriptions_org ON state_subscriptions(organization_id);
CREATE INDEX IF NOT EXISTS idx_state_subscriptions_system ON state_subscriptions(external_system);
CREATE INDEX IF NOT EXISTS idx_state_subscriptions_active ON state_subscriptions(active) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_state_subscriptions_heartbeat ON state_subscriptions(last_heartbeat_at);

ALTER TABLE state_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org state_subscriptions" ON state_subscriptions FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 4: STATE CONVERGENCE GUARANTEE ==========
CREATE TABLE IF NOT EXISTS state_divergences (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  authoritative_state TEXT NOT NULL,
  external_state TEXT NOT NULL, -- What external system believes
  divergence_type TEXT NOT NULL CHECK (divergence_type IN ('state_mismatch', 'finality_mismatch', 'timing_mismatch', 'origin_mismatch')),
  resolution_status TEXT NOT NULL DEFAULT 'pending' CHECK (resolution_status IN ('pending', 'reconciling', 'resolved', 'escalated')),
  resolution_action TEXT, -- 'update_external', 'revert_external', 'create_settlement', 'escalate'
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_state_divergences_org ON state_divergences(organization_id);
CREATE INDEX IF NOT EXISTS idx_state_divergences_system ON state_divergences(external_system);
CREATE INDEX IF NOT EXISTS idx_state_divergences_status ON state_divergences(resolution_status) WHERE resolution_status = 'pending';
CREATE INDEX IF NOT EXISTS idx_state_divergences_subject ON state_divergences(subject_type, subject_fingerprint);

ALTER TABLE state_divergences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org state_divergences" ON state_divergences FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 6: PASSIVE SYSTEM MODE ==========
ALTER TABLE operational_preferences
  ADD COLUMN IF NOT EXISTS system_mode TEXT DEFAULT 'active' CHECK (system_mode IN ('active', 'passive'));

CREATE INDEX IF NOT EXISTS idx_operational_preferences_mode ON operational_preferences(system_mode) WHERE system_mode = 'passive';

-- ========== SECTION 7: MULTI-SYSTEM CONSISTENCY ==========
CREATE TABLE IF NOT EXISTS distributed_state_transitions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  transaction_id TEXT NOT NULL UNIQUE, -- Distributed transaction identifier
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  target_state TEXT NOT NULL,
  participating_systems TEXT[] NOT NULL, -- ['ticket_system', 'billing_system', 'identity_system']
  transition_status TEXT NOT NULL DEFAULT 'pending' CHECK (transition_status IN ('pending', 'prepared', 'committed', 'aborted')),
  prepared_at TIMESTAMPTZ,
  committed_at TIMESTAMPTZ,
  aborted_at TIMESTAMPTZ,
  abort_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type, subject_fingerprint, target_state)
);

CREATE INDEX IF NOT EXISTS idx_distributed_transitions_org ON distributed_state_transitions(organization_id);
CREATE INDEX IF NOT EXISTS idx_distributed_transitions_transaction ON distributed_state_transitions(transaction_id);
CREATE INDEX IF NOT EXISTS idx_distributed_transitions_status ON distributed_state_transitions(transition_status) WHERE transition_status IN ('pending', 'prepared');
CREATE INDEX IF NOT EXISTS idx_distributed_transitions_subject ON distributed_state_transitions(subject_type, subject_fingerprint);

ALTER TABLE distributed_state_transitions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org distributed_state_transitions" ON distributed_state_transitions FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Track per-system participation in distributed transactions
CREATE TABLE IF NOT EXISTS distributed_transaction_participants (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  transaction_id TEXT NOT NULL REFERENCES distributed_state_transitions(transaction_id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  participant_status TEXT NOT NULL DEFAULT 'pending' CHECK (participant_status IN ('pending', 'prepared', 'committed', 'aborted')),
  prepared_at TIMESTAMPTZ,
  committed_at TIMESTAMPTZ,
  aborted_at TIMESTAMPTZ,
  UNIQUE(transaction_id, external_system)
);

CREATE INDEX IF NOT EXISTS idx_transaction_participants_transaction ON distributed_transaction_participants(transaction_id);
CREATE INDEX IF NOT EXISTS idx_transaction_participants_system ON distributed_transaction_participants(external_system);
CREATE INDEX IF NOT EXISTS idx_transaction_participants_status ON distributed_transaction_participants(participant_status) WHERE participant_status IN ('pending', 'prepared');

ALTER TABLE distributed_transaction_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org distributed_transaction_participants" ON distributed_transaction_participants FOR ALL USING (
  transaction_id IN (SELECT transaction_id FROM distributed_state_transitions WHERE organization_id IN (SELECT id FROM organizations WHERE id = organization_id))
);

-- Triggers
CREATE TRIGGER update_derived_states_updated_at
  BEFORE UPDATE ON derived_states
  FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
