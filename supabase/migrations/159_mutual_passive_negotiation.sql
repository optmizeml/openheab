-- MUTUAL PASSIVE NEGOTIATION LAYER (MPNL)
-- Read-side only trust layer for counterparty pairs with repeated irreversible outcomes.

-- ========== SECTION 1: COUNTERPARTY RELATIONSHIPS ==========
CREATE TABLE IF NOT EXISTS counterparty_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_fingerprint TEXT NOT NULL, -- Domain-level fingerprint (no PII)
  shared_irreversible_count INTEGER NOT NULL DEFAULT 0,
  shared_conflict_resolutions INTEGER NOT NULL DEFAULT 0,
  contradiction_rate NUMERIC NOT NULL DEFAULT 0, -- conflicts / irreversible_count (0-1)
  last_shared_event_at TIMESTAMPTZ,
  trust_window_until TIMESTAMPTZ, -- NULL if not in trust window
  trust_mode TEXT NOT NULL DEFAULT 'none' CHECK (trust_mode IN ('none', 'provisional', 'mutual_passive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_relationships_org ON counterparty_relationships(org_a_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_relationships_trust ON counterparty_relationships(org_a_id, trust_mode, trust_window_until) WHERE trust_mode = 'mutual_passive';
CREATE INDEX IF NOT EXISTS idx_counterparty_relationships_fingerprint ON counterparty_relationships(org_a_id, org_b_fingerprint);
CREATE INDEX IF NOT EXISTS idx_counterparty_relationships_window ON counterparty_relationships(trust_window_until) WHERE trust_window_until IS NOT NULL;

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_counterparty_relationships_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER counterparty_relationships_updated_at
  BEFORE UPDATE ON counterparty_relationships
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_relationships_updated_at();

-- RLS (internal service role only)
ALTER TABLE counterparty_relationships ENABLE ROW LEVEL SECURITY;

-- Service role can access (internal table)
CREATE POLICY counterparty_relationships_service ON counterparty_relationships
  FOR ALL USING (true); -- Service role bypasses RLS
