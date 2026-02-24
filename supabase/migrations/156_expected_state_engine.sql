-- OPERATIONAL EXPECTATION ENGINE
-- ExecutionOS becomes a source of expectation, not just truth.
-- External systems can act before events happen based on predictions.

-- ========== EXPECTED STATES ==========
CREATE TABLE IF NOT EXISTS expected_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  predicted_state TEXT NOT NULL,
  confidence NUMERIC NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  expected_at TIMESTAMPTZ NOT NULL,
  basis JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  invalidated BOOLEAN NOT NULL DEFAULT false,
  realization_event_id UUID REFERENCES execution_events(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  UNIQUE(subject_type, subject_fingerprint, expected_at)
);

CREATE INDEX IF NOT EXISTS idx_expected_states_subject ON expected_states(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_expected_states_expected_at ON expected_states(expected_at) WHERE invalidated = false;
CREATE INDEX IF NOT EXISTS idx_expected_states_org ON expected_states(organization_id);
CREATE INDEX IF NOT EXISTS idx_expected_states_confidence ON expected_states(confidence) WHERE confidence > 0.8 AND invalidated = false;

-- ========== EXPECTATION OUTCOMES ==========
CREATE TABLE IF NOT EXISTS expectation_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expected_state_id UUID NOT NULL REFERENCES expected_states(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL CHECK (outcome IN ('realized', 'diverged', 'cancelled')),
  actual_state TEXT,
  measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delay_seconds INTEGER,
  confidence_error NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expectation_outcomes_state ON expectation_outcomes(expected_state_id);
CREATE INDEX IF NOT EXISTS idx_expectation_outcomes_outcome ON expectation_outcomes(outcome);
CREATE INDEX IF NOT EXISTS idx_expectation_outcomes_measured ON expectation_outcomes(measured_at);

-- ========== ORGANIZATION EXPECTATION ACCURACY ==========
CREATE TABLE IF NOT EXISTS organization_expectation_accuracy (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  rolling_accuracy NUMERIC NOT NULL DEFAULT 1.0 CHECK (rolling_accuracy >= 0 AND rolling_accuracy <= 1),
  last_7d NUMERIC NOT NULL DEFAULT 1.0 CHECK (last_7d >= 0 AND last_7d <= 1),
  last_30d NUMERIC NOT NULL DEFAULT 1.0 CHECK (last_30d >= 0 AND last_30d <= 1),
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  total_expectations INTEGER NOT NULL DEFAULT 0,
  realized_count INTEGER NOT NULL DEFAULT 0,
  diverged_count INTEGER NOT NULL DEFAULT 0,
  cancelled_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_org_expectation_accuracy_rolling ON organization_expectation_accuracy(rolling_accuracy);

-- ========== PREPARATION EVENTS ==========
CREATE TABLE IF NOT EXISTS preparation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expected_state_id UUID NOT NULL REFERENCES expected_states(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  preparation_action TEXT NOT NULL,
  preparation_state JSONB NOT NULL DEFAULT '{}',
  prepared_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  realized_at TIMESTAMPTZ,
  reverted_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared', 'realized', 'reverted', 'diverged')),
  settlement_id UUID REFERENCES settlement_records(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_preparation_events_state ON preparation_events(expected_state_id);
CREATE INDEX IF NOT EXISTS idx_preparation_events_org ON preparation_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_preparation_events_status ON preparation_events(status);
CREATE INDEX IF NOT EXISTS idx_preparation_events_prepared ON preparation_events(prepared_at);

-- RLS
ALTER TABLE expected_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE expectation_outcomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_expectation_accuracy ENABLE ROW LEVEL SECURITY;
ALTER TABLE preparation_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org expected_states" ON expected_states FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org expectation_outcomes" ON expectation_outcomes FOR ALL USING (
  expected_state_id IN (SELECT id FROM expected_states WHERE organization_id IN (SELECT id FROM organizations WHERE id = organization_id))
);
CREATE POLICY "Org expectation_accuracy" ON organization_expectation_accuracy FOR SELECT USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org preparation_events" ON preparation_events FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
