-- Counterparty network graph, shared state cache, temporal accuracy (Phases 15, 18, 20)

-- ========== PHASE 15: NETWORK EDGES ==========
CREATE TABLE IF NOT EXISTS network_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_a_id UUID NOT NULL,
  org_b_fingerprint TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  irreversible_count INT NOT NULL DEFAULT 0,
  reliance_count INT NOT NULL DEFAULT 0,
  must_rely_count INT NOT NULL DEFAULT 0,
  conflict_count INT NOT NULL DEFAULT 0,
  last_event_execution_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_network_edges_org_a ON network_edges(org_a_id);
CREATE INDEX IF NOT EXISTS idx_network_edges_org_b_fp ON network_edges(org_b_fingerprint);
CREATE INDEX IF NOT EXISTS idx_network_edges_last_seen ON network_edges(last_seen_at DESC);

ALTER TABLE network_edges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_edges" ON network_edges;
CREATE POLICY "Service role network_edges" ON network_edges FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== PHASE 18: SHARED STATE CACHE ==========
CREATE TABLE IF NOT EXISTS shared_state_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_fingerprint TEXT NOT NULL,
  canonical_state_hash TEXT NOT NULL,
  last_confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  org_scope UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(subject_fingerprint, canonical_state_hash)
);

CREATE INDEX IF NOT EXISTS idx_shared_state_cache_subject ON shared_state_cache(subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_shared_state_cache_hash ON shared_state_cache(canonical_state_hash);

ALTER TABLE shared_state_cache ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role shared_state_cache" ON shared_state_cache;
CREATE POLICY "Service role shared_state_cache" ON shared_state_cache FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== PHASE 20: NETWORK TEMPORAL ACCURACY ==========
CREATE TABLE IF NOT EXISTS network_temporal_accuracy (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  counterparty TEXT NOT NULL,
  expected_events INT NOT NULL DEFAULT 0,
  realized_events INT NOT NULL DEFAULT 0,
  accuracy NUMERIC(5,4) NOT NULL DEFAULT 0,
  window_start DATE NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, counterparty, window_start)
);

CREATE INDEX IF NOT EXISTS idx_network_temporal_accuracy_org ON network_temporal_accuracy(org_id);
CREATE INDEX IF NOT EXISTS idx_network_temporal_accuracy_counterparty ON network_temporal_accuracy(counterparty);

ALTER TABLE network_temporal_accuracy ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_temporal_accuracy" ON network_temporal_accuracy;
CREATE POLICY "Service role network_temporal_accuracy" ON network_temporal_accuracy FOR ALL TO service_role USING (true) WITH CHECK (true);
