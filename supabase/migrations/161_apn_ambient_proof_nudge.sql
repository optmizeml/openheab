-- AMBIENT PROOF NUDGE (APN) LAYER
-- Presentation-only nudge appearing in operational surfaces when manual follow-up verification is irrational.
-- Does not modify OperationalState, finality, canonical truth, or proof artifacts.

-- ========== SECTION 1: EXTEND COUNTERPARTY BENEFIT ROLLUPS ==========
ALTER TABLE counterparty_benefit_rollups
  ADD COLUMN IF NOT EXISTS finalized_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS must_rely_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS irreversible_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS conflict_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS counterfactual_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS apn_eligible BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS apn_reason_code TEXT,
  ADD COLUMN IF NOT EXISTS apn_line TEXT,
  ADD COLUMN IF NOT EXISTS apn_copy_version INTEGER NOT NULL DEFAULT 1;

-- Indexes for APN queries
CREATE INDEX IF NOT EXISTS idx_counterparty_benefit_rollups_apn_eligible ON counterparty_benefit_rollups(apn_eligible, computed_at DESC) WHERE apn_eligible = true;
CREATE INDEX IF NOT EXISTS idx_counterparty_benefit_rollups_org_computed ON counterparty_benefit_rollups(org_a_id, org_b_fingerprint, computed_at DESC);
