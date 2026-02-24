-- BILATERAL TRUST NETWORK (BTN)
-- ExecutionOS as neutral verification layer; two organizations rely on shared operational truth.

-- ========== SECTION 1: COUNTERPARTY LINK MODEL ==========
CREATE TABLE IF NOT EXISTS counterparty_links (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL CHECK (relationship_type IN ('vendor', 'customer', 'partner', 'platform')),
  trust_mode TEXT NOT NULL DEFAULT 'observe' CHECK (trust_mode IN ('observe', 'assist', 'enforce')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_id)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_links_org_a ON counterparty_links(org_a_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_links_org_b ON counterparty_links(org_b_id);

CREATE TABLE IF NOT EXISTS shared_subjects (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  counterparty_link_id TEXT NOT NULL REFERENCES counterparty_links(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  subject_fingerprint TEXT NOT NULL,
  authoritative_state_id TEXT REFERENCES authoritative_states(id) ON DELETE SET NULL,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(counterparty_link_id, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_shared_subjects_link ON shared_subjects(counterparty_link_id);
CREATE INDEX IF NOT EXISTS idx_shared_subjects_state ON shared_subjects(authoritative_state_id);

-- ========== SECTION 2: MUTUAL STATE ACCEPTANCE ==========
CREATE TABLE IF NOT EXISTS state_acceptance_policies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  minimum_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.85 CHECK (minimum_confidence >= 0 AND minimum_confidence <= 1),
  accepted_from_executionos BOOLEAN NOT NULL DEFAULT false,
  auto_accept_actions JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type)
);

CREATE INDEX IF NOT EXISTS idx_state_acceptance_org ON state_acceptance_policies(organization_id);
CREATE INDEX IF NOT EXISTS idx_state_acceptance_subject ON state_acceptance_policies(subject_type);

-- ========== SECTION 3: SHARED STATE BROADCAST ==========
CREATE TABLE IF NOT EXISTS bilateral_confirmations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  authoritative_state_id TEXT NOT NULL REFERENCES authoritative_states(id) ON DELETE CASCADE,
  counterparty_link_id TEXT NOT NULL REFERENCES counterparty_links(id) ON DELETE CASCADE,
  org_a_action TEXT,
  org_b_action TEXT,
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bilateral_confirmations_state ON bilateral_confirmations(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_bilateral_confirmations_link ON bilateral_confirmations(counterparty_link_id);

-- ========== SECTION 4: DISPUTE ELIMINATION MODE ==========
CREATE TABLE IF NOT EXISTS dispute_override_rules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  fallback_mode TEXT NOT NULL CHECK (fallback_mode IN ('manual_review', 'executionos_final')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type)
);

CREATE INDEX IF NOT EXISTS idx_dispute_override_org ON dispute_override_rules(organization_id);

-- ========== SECTION 6: NETWORK METRICS ==========
CREATE TABLE IF NOT EXISTS network_acceptance_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  subject_type TEXT NOT NULL,
  prevented_manual_reviews INTEGER NOT NULL DEFAULT 0,
  prevented_disputes INTEGER NOT NULL DEFAULT 0,
  automated_transactions INTEGER NOT NULL DEFAULT 0,
  event_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_network_acceptance_subject ON network_acceptance_events(subject_type);
CREATE INDEX IF NOT EXISTS idx_network_acceptance_event_at ON network_acceptance_events(event_at);

-- RLS
ALTER TABLE counterparty_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE state_acceptance_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE bilateral_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispute_override_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE network_acceptance_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org counterparty_links (a or b)" ON counterparty_links FOR ALL USING (
  org_a_id IN (SELECT id FROM organizations WHERE id = org_a_id)
  OR org_b_id IN (SELECT id FROM organizations WHERE id = org_b_id)
);
CREATE POLICY "Link shared_subjects" ON shared_subjects FOR ALL USING (
  counterparty_link_id IN (SELECT id FROM counterparty_links)
);
CREATE POLICY "Org state_acceptance_policies" ON state_acceptance_policies FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Link bilateral_confirmations" ON bilateral_confirmations FOR ALL USING (
  counterparty_link_id IN (SELECT id FROM counterparty_links)
);
CREATE POLICY "Org dispute_override_rules" ON dispute_override_rules FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "System network_acceptance_events" ON network_acceptance_events FOR ALL USING (true);

-- Triggers
CREATE TRIGGER update_counterparty_links_updated_at
  BEFORE UPDATE ON counterparty_links FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_shared_subjects_updated_at
  BEFORE UPDATE ON shared_subjects FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_state_acceptance_policies_updated_at
  BEFORE UPDATE ON state_acceptance_policies FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_dispute_override_rules_updated_at
  BEFORE UPDATE ON dispute_override_rules FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
