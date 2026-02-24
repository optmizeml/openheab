-- Autonomous Interoperability Layer — Counterparty compatibility state tracking

CREATE TABLE IF NOT EXISTS counterparty_compatibility_state (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('observe', 'assist', 'rely', 'delegate')),
  last_transition_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  transition_reason TEXT NULL,
  PRIMARY KEY (org_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_state_org
  ON counterparty_compatibility_state(org_id, last_transition_at DESC);

CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_state_fingerprint
  ON counterparty_compatibility_state(counterparty_fingerprint);

ALTER TABLE counterparty_compatibility_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role counterparty_compatibility_state" ON counterparty_compatibility_state;
CREATE POLICY "Service role counterparty_compatibility_state" ON counterparty_compatibility_state
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE counterparty_compatibility_state IS 'Tracks compatibility mode transitions per counterparty. Derived from operational history only.';
