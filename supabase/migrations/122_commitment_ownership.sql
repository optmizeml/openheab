/**
 * COMMITMENT OWNERSHIP ENGINE
 * 
 * ExecutionOS tracks and enforces commitments - things expected to happen
 * in the future regardless of whether signals appear
 */

-- Commitment: Core entity for tracking operational promises
CREATE TABLE IF NOT EXISTS commitments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('billing', 'support', 'contract', 'compliance', 'vendor', 'internal')),
  expected_cadence TEXT NOT NULL CHECK (expected_cadence IN ('once', 'recurring', 'conditional')),
  expected_next_occurrence TIMESTAMPTZ NOT NULL,
  tolerance_window_hours INTEGER NOT NULL DEFAULT 24, -- Hours after expected time before violation
  owner_type TEXT NOT NULL CHECK (owner_type IN ('system', 'vendor', 'human')),
  source TEXT NOT NULL CHECK (source IN ('email', 'portal', 'manual', 'inferred', 'pattern')),
  status TEXT NOT NULL DEFAULT 'healthy' CHECK (status IN ('healthy', 'due_soon', 'overdue', 'violated')),
  guarantee_linked TEXT REFERENCES guarantees(id) ON DELETE SET NULL,
  created_from_pattern TEXT REFERENCES global_patterns(pattern_id) ON DELETE SET NULL,
  domain TEXT, -- Vendor domain if applicable
  metadata JSONB DEFAULT '{}',
  last_occurrence_at TIMESTAMPTZ,
  occurrence_count INTEGER NOT NULL DEFAULT 0,
  violation_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commitments_org_id ON commitments(organization_id);
CREATE INDEX IF NOT EXISTS idx_commitments_status ON commitments(status);
CREATE INDEX IF NOT EXISTS idx_commitments_expected_next ON commitments(expected_next_occurrence) WHERE status IN ('healthy', 'due_soon');
CREATE INDEX IF NOT EXISTS idx_commitments_guarantee ON commitments(guarantee_linked) WHERE guarantee_linked IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_commitments_category ON commitments(category);

-- RLS Policies
ALTER TABLE commitments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view commitments"
  ON commitments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = commitments.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org members can create commitments"
  ON commitments FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = commitments.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage commitments"
  ON commitments FOR ALL
  USING (true);

-- Commitment Occurrences: Track when commitments are fulfilled
CREATE TABLE IF NOT EXISTS commitment_occurrences (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  commitment_id TEXT NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  detected_via TEXT CHECK (detected_via IN ('signal', 'manual', 'verification', 'follow_up')),
  proof_id TEXT, -- Links to proof_anchors or action_records
  verified BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commitment_occurrences_commitment ON commitment_occurrences(commitment_id);
CREATE INDEX IF NOT EXISTS idx_commitment_occurrences_occurred_at ON commitment_occurrences(occurred_at DESC);

-- RLS Policies
ALTER TABLE commitment_occurrences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view occurrences"
  ON commitment_occurrences FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM commitments
      WHERE commitments.id = commitment_occurrences.commitment_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = commitments.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage occurrences"
  ON commitment_occurrences FOR ALL
  USING (true);

-- Commitment Follow-ups: Track follow-up actions for overdue commitments
CREATE TABLE IF NOT EXISTS commitment_follow_ups (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  commitment_id TEXT NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  follow_up_type TEXT NOT NULL CHECK (follow_up_type IN ('email', 'portal_check', 'support_ticket', 'escalation')),
  action_description TEXT NOT NULL,
  execution_run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executing', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_commitment_follow_ups_commitment ON commitment_follow_ups(commitment_id);
CREATE INDEX IF NOT EXISTS idx_commitment_follow_ups_status ON commitment_follow_ups(status) WHERE status IN ('pending', 'executing');

-- RLS Policies
ALTER TABLE commitment_follow_ups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view follow-ups"
  ON commitment_follow_ups FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM commitments
      WHERE commitments.id = commitment_follow_ups.commitment_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = commitments.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage follow-ups"
  ON commitment_follow_ups FOR ALL
  USING (true);

-- Trust State: Track organization trust level with ExecutionOS
CREATE TABLE IF NOT EXISTS trust_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE UNIQUE,
  trust_level TEXT NOT NULL DEFAULT 'observer' CHECK (trust_level IN ('observer', 'assistant', 'operator', 'owner')),
  commitment_success_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.0 CHECK (commitment_success_rate >= 0 AND commitment_success_rate <= 100),
  total_commitments INTEGER NOT NULL DEFAULT 0,
  fulfilled_commitments INTEGER NOT NULL DEFAULT 0,
  violated_commitments INTEGER NOT NULL DEFAULT 0,
  days_at_current_level INTEGER NOT NULL DEFAULT 0,
  last_upgraded_at TIMESTAMPTZ,
  upgrade_criteria_met JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trust_states_org_id ON trust_states(organization_id);
CREATE INDEX IF NOT EXISTS idx_trust_states_level ON trust_states(trust_level);

-- RLS Policies
ALTER TABLE trust_states ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view trust state"
  ON trust_states FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = trust_states.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage trust states"
  ON trust_states FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_commitments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_commitments_updated_at
  BEFORE UPDATE ON commitments
  FOR EACH ROW
  EXECUTE FUNCTION update_commitments_updated_at();

CREATE TRIGGER update_trust_states_updated_at
  BEFORE UPDATE ON trust_states
  FOR EACH ROW
  EXECUTE FUNCTION update_commitments_updated_at();

-- Function: Calculate next occurrence for recurring commitments
CREATE OR REPLACE FUNCTION calculate_next_occurrence(
  p_commitment_id TEXT,
  p_last_occurrence TIMESTAMPTZ
)
RETURNS TIMESTAMPTZ AS $$
DECLARE
  v_cadence TEXT;
  v_metadata JSONB;
  v_interval_days INTEGER;
BEGIN
  SELECT expected_cadence, metadata INTO v_cadence, v_metadata
  FROM commitments
  WHERE id = p_commitment_id;

  -- Extract interval from metadata or use defaults
  IF v_metadata->>'interval_days' IS NOT NULL THEN
    v_interval_days := (v_metadata->>'interval_days')::INTEGER;
  ELSIF v_cadence = 'recurring' THEN
    -- Default monthly if not specified
    v_interval_days := 30;
  ELSE
    RETURN NULL;
  END IF;

  RETURN p_last_occurrence + (v_interval_days || ' days')::INTERVAL;
END;
$$ LANGUAGE plpgsql;
