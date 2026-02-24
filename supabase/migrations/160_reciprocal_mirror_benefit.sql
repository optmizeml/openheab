-- RECIPROCAL MIRROR BENEFIT (RMB) LAYER
-- Presentation-only layer showing neutral operational drag avoided.
-- Does not modify OperationalState, finality, canonical truth, or proof artifacts.

-- ========== SECTION 1: COUNTERPARTY BENEFIT ROLLUPS ==========
CREATE TABLE IF NOT EXISTS counterparty_benefit_rollups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_fingerprint TEXT NOT NULL, -- Domain-level fingerprint (no PII)
  window_days INTEGER NOT NULL DEFAULT 30,
  irreversible_events INTEGER NOT NULL DEFAULT 0,
  must_rely_events INTEGER NOT NULL DEFAULT 0,
  conflict_events INTEGER NOT NULL DEFAULT 0,
  receipt_verifications INTEGER NOT NULL DEFAULT 0,
  proof_page_opens INTEGER NOT NULL DEFAULT 0,
  proof_publications INTEGER NOT NULL DEFAULT 0,
  counterfactual_executions INTEGER NOT NULL DEFAULT 0,
  estimated_manual_checks_avoided INTEGER NOT NULL DEFAULT 0,
  estimated_followups_avoided INTEGER NOT NULL DEFAULT 0,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_fingerprint, window_days)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_benefit_rollups_org ON counterparty_benefit_rollups(org_a_id, org_b_fingerprint);
CREATE INDEX IF NOT EXISTS idx_counterparty_benefit_rollups_computed ON counterparty_benefit_rollups(computed_at);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_counterparty_benefit_rollups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER counterparty_benefit_rollups_updated_at
  BEFORE UPDATE ON counterparty_benefit_rollups
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_benefit_rollups_updated_at();

-- RLS (internal service role only)
ALTER TABLE counterparty_benefit_rollups ENABLE ROW LEVEL SECURITY;

-- Service role can access (internal table)
CREATE POLICY counterparty_benefit_rollups_service ON counterparty_benefit_rollups
  FOR ALL USING (true); -- Service role bypasses RLS
