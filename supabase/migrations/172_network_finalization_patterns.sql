-- Phase 27: Finalization predictor — deterministic timing from protocol history

CREATE TABLE IF NOT EXISTS network_finalization_patterns (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  avg_seconds_to_irreversible NUMERIC NOT NULL DEFAULT 0,
  p95_seconds_to_irreversible NUMERIC NOT NULL DEFAULT 0,
  samples INTEGER NOT NULL DEFAULT 0,
  sum_seconds NUMERIC NOT NULL DEFAULT 0,
  sum_squared_seconds NUMERIC NOT NULL DEFAULT 0,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, counterparty_fingerprint, subject_type)
);

CREATE INDEX IF NOT EXISTS idx_network_finalization_patterns_org ON network_finalization_patterns(org_id);
CREATE INDEX IF NOT EXISTS idx_network_finalization_patterns_updated ON network_finalization_patterns(last_updated);

ALTER TABLE network_finalization_patterns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_finalization_patterns" ON network_finalization_patterns;
CREATE POLICY "Service role network_finalization_patterns" ON network_finalization_patterns FOR ALL TO service_role USING (true) WITH CHECK (true);
