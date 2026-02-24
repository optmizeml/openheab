-- Protocol Gravity Layer — Counterparty coordination state tracking

CREATE TABLE IF NOT EXISTS counterparty_coordination_state (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  coordination_level TEXT NOT NULL CHECK (coordination_level IN ('none', 'observing', 'mirroring', 'synchronized')),
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  transition_reason TEXT NULL,
  PRIMARY KEY (org_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_coordination_state_org
  ON counterparty_coordination_state(org_id, last_updated DESC);

CREATE INDEX IF NOT EXISTS idx_counterparty_coordination_state_fingerprint
  ON counterparty_coordination_state(counterparty_fingerprint);

ALTER TABLE counterparty_coordination_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role counterparty_coordination_state" ON counterparty_coordination_state;
CREATE POLICY "Service role counterparty_coordination_state" ON counterparty_coordination_state
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE counterparty_coordination_state IS 'Tracks coordination level between organizations. Derived from operational history only.';
