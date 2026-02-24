-- Behavior modes and handshake state (Phases 21, 24)

-- ========== PHASE 21: NETWORK BEHAVIOR MODES ==========
CREATE TABLE IF NOT EXISTS network_behavior_modes (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'verify' CHECK (mode IN ('verify', 'assisted', 'passive', 'delegated')),
  upgraded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_network_behavior_modes_org ON network_behavior_modes(org_id);
CREATE INDEX IF NOT EXISTS idx_network_behavior_modes_mode ON network_behavior_modes(mode);

ALTER TABLE network_behavior_modes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_behavior_modes" ON network_behavior_modes;
CREATE POLICY "Service role network_behavior_modes" ON network_behavior_modes FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== PHASE 24: COUNTERPARTY HANDSHAKE STATE ==========
CREATE TABLE IF NOT EXISTS network_handshakes (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  last_seen_mode TEXT NOT NULL DEFAULT 'verify' CHECK (last_seen_mode IN ('verify', 'assisted', 'passive', 'delegated')),
  last_confirmed_execution_event TEXT NULL,
  handshake_level TEXT NOT NULL DEFAULT 'none' CHECK (handshake_level IN ('none', 'observed', 'recurring', 'established')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_network_handshakes_org ON network_handshakes(org_id);
CREATE INDEX IF NOT EXISTS idx_network_handshakes_level ON network_handshakes(handshake_level);

ALTER TABLE network_handshakes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_handshakes" ON network_handshakes;
CREATE POLICY "Service role network_handshakes" ON network_handshakes FOR ALL TO service_role USING (true) WITH CHECK (true);
