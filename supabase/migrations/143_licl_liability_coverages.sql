-- LIABILITY & INSURANCE CONVERSION LAYER (LICL)
-- ExecutionOS outcomes become insurable operational guarantees.

-- ========== SECTION 1: LIABILITY COVERAGE MODEL ==========
CREATE TABLE IF NOT EXISTS liability_coverages (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  coverage_type TEXT NOT NULL CHECK (coverage_type IN ('billing', 'access', 'cancellation', 'refund', 'compliance')),
  max_coverage_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (max_coverage_amount >= 0),
  deductible NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (deductible >= 0),
  active BOOLEAN NOT NULL DEFAULT true,
  policy_version TEXT NOT NULL DEFAULT '1.0',
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_liability_coverages_org ON liability_coverages(organization_id);
CREATE INDEX IF NOT EXISTS idx_liability_coverages_type ON liability_coverages(coverage_type);
CREATE INDEX IF NOT EXISTS idx_liability_coverages_active ON liability_coverages(active) WHERE active = true;

-- ========== SECTION 2: COVERED EXECUTION RECORDS ==========
CREATE TABLE IF NOT EXISTS covered_executions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  delegation_intent_id TEXT REFERENCES delegation_intents(id) ON DELETE SET NULL,
  attestation_id TEXT,
  authoritative_state_id TEXT REFERENCES authoritative_states(id) ON DELETE SET NULL,
  coverage_id TEXT NOT NULL REFERENCES liability_coverages(id) ON DELETE CASCADE,
  covered BOOLEAN NOT NULL DEFAULT true,
  coverage_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  risk_score NUMERIC(5, 4) NOT NULL DEFAULT 0 CHECK (risk_score >= 0 AND risk_score <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_covered_executions_intent ON covered_executions(delegation_intent_id);
CREATE INDEX IF NOT EXISTS idx_covered_executions_coverage ON covered_executions(coverage_id);
CREATE INDEX IF NOT EXISTS idx_covered_executions_authoritative ON covered_executions(authoritative_state_id);

-- ========== SECTION 5: CLAIM TRIGGERING ==========
CREATE TABLE IF NOT EXISTS liability_claims (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  covered_execution_id TEXT NOT NULL REFERENCES covered_executions(id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('contradiction', 'reversal_failure', 'dispute_loss')),
  claim_status TEXT NOT NULL DEFAULT 'open' CHECK (claim_status IN ('open', 'investigating', 'approved', 'denied', 'paid')),
  payout_amount NUMERIC(14, 2) DEFAULT 0 CHECK (payout_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_liability_claims_execution ON liability_claims(covered_execution_id);
CREATE INDEX IF NOT EXISTS idx_liability_claims_status ON liability_claims(claim_status);

-- ========== SECTION 6: RISK POOL METRICS ==========
CREATE TABLE IF NOT EXISTS risk_pool_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  scope TEXT NOT NULL DEFAULT 'global' CHECK (scope IN ('global', 'organization')),
  total_covered_executions INTEGER NOT NULL DEFAULT 0,
  contradiction_count INTEGER NOT NULL DEFAULT 0,
  contradiction_rate NUMERIC(8, 6) NOT NULL DEFAULT 0,
  total_payout NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_coverage_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payout_ratio NUMERIC(8, 6) NOT NULL DEFAULT 0,
  rolling_confidence_adjustment NUMERIC(5, 4) NOT NULL DEFAULT 0,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, scope)
);

CREATE INDEX IF NOT EXISTS idx_risk_pool_metrics_org ON risk_pool_metrics(organization_id);

-- RLS
ALTER TABLE liability_coverages ENABLE ROW LEVEL SECURITY;
ALTER TABLE covered_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE liability_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE risk_pool_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org liability_coverages" ON liability_coverages FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org covered_executions via coverage" ON covered_executions FOR ALL USING (
  coverage_id IN (SELECT id FROM liability_coverages)
);
CREATE POLICY "Org liability_claims via covered" ON liability_claims FOR ALL USING (
  covered_execution_id IN (SELECT id FROM covered_executions WHERE coverage_id IN (SELECT id FROM liability_coverages))
);
CREATE POLICY "Org risk_pool_metrics" ON risk_pool_metrics FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Triggers
CREATE TRIGGER update_liability_coverages_updated_at
  BEFORE UPDATE ON liability_coverages FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
