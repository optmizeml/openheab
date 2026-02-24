-- COORDINATION GRAVITY LAYER
-- Makes systems that are not connected to ExecutionOS operationally expensive to interact with.
-- ExecutionOS becomes the default operational coordination layer through economic incentives.

-- ========== SECTION 1: PARTICIPATION CLASS ==========
CREATE TABLE IF NOT EXISTS participation_classes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  participant_class TEXT NOT NULL CHECK (participant_class IN ('native', 'connected', 'unverified', 'adversarial')),
  classification_reason TEXT NOT NULL,
  classification_basis JSONB NOT NULL DEFAULT '{}',
  classified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE(organization_id)
);

CREATE INDEX IF NOT EXISTS idx_participation_classes_org ON participation_classes(organization_id);
CREATE INDEX IF NOT EXISTS idx_participation_classes_class ON participation_classes(participant_class);
CREATE INDEX IF NOT EXISTS idx_participation_classes_expires ON participation_classes(expires_at) WHERE expires_at IS NOT NULL;

ALTER TABLE participation_classes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org participation_classes" ON participation_classes FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 2: OPERATIONAL COST SIGNAL ==========
-- Computed dynamically, no table needed (included in responses)

-- ========== SECTION 3: TRUST ROUTING ==========
CREATE TABLE IF NOT EXISTS counterparty_compatibility (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  compatibility_score DECIMAL(5, 4) NOT NULL DEFAULT 0.5 CHECK (compatibility_score >= 0 AND compatibility_score <= 1),
  shared_settlement_success_rate DECIMAL(5, 4) NOT NULL DEFAULT 0,
  assumed_state_reliability DECIMAL(5, 4) NOT NULL DEFAULT 0,
  contradiction_rate DECIMAL(5, 4) NOT NULL DEFAULT 0,
  integration_stage_match BOOLEAN NOT NULL DEFAULT false,
  interaction_count INTEGER NOT NULL DEFAULT 0,
  last_interaction_at TIMESTAMPTZ,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_id)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_org_a ON counterparty_compatibility(org_a_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_org_b ON counterparty_compatibility(org_b_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_score ON counterparty_compatibility(compatibility_score DESC);

ALTER TABLE counterparty_compatibility ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org counterparty_compatibility" ON counterparty_compatibility FOR ALL USING (
  org_a_id IN (SELECT id FROM organizations WHERE id = org_a_id)
  OR org_b_id IN (SELECT id FROM organizations WHERE id = org_b_id)
);

-- ========== SECTION 4: NETWORK PRIORITY ==========
-- Handled in application logic (faster finality, earlier assumptions for native)

-- ========== SECTION 5: INTERACTION TAX ==========
-- Handled in application logic (more verification classes, slower finality for unverified)

-- ========== SECTION 6: MARKET MEMORY ==========
CREATE TABLE IF NOT EXISTS operational_reputation (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  reputation_score DECIMAL(5, 4) NOT NULL DEFAULT 0.5 CHECK (reputation_score >= 0 AND reputation_score <= 1),
  settlement_reliability DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  assumption_accuracy DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  contradiction_frequency DECIMAL(5, 4) NOT NULL DEFAULT 0,
  divergence_resolution_rate DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  network_participation_level TEXT NOT NULL DEFAULT 'unverified' CHECK (network_participation_level IN ('native', 'connected', 'unverified', 'adversarial')),
  total_interactions INTEGER NOT NULL DEFAULT 0,
  successful_interactions INTEGER NOT NULL DEFAULT 0,
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id)
);

CREATE INDEX IF NOT EXISTS idx_operational_reputation_org ON operational_reputation(organization_id);
CREATE INDEX IF NOT EXISTS idx_operational_reputation_score ON operational_reputation(reputation_score DESC);
CREATE INDEX IF NOT EXISTS idx_operational_reputation_participation ON operational_reputation(network_participation_level);

ALTER TABLE operational_reputation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view operational_reputation" ON operational_reputation FOR SELECT USING (true);
CREATE POLICY "Org operational_reputation" ON operational_reputation FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
