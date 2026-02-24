-- ExecutionOS v2.7 — AHA wiring. Subject-level snapshots for trust progress and stability (deterministic).
-- No PII. No org identity in tables.

-- Reliance snapshot: last known level per subject for trust_progress.improved
CREATE TABLE IF NOT EXISTS subject_reliance_snapshot (
  subject_hash TEXT PRIMARY KEY,
  last_reliance_level TEXT NOT NULL DEFAULT 'verify'
    CHECK (last_reliance_level IN ('verify', 'consistent', 'reliable', 'trusted')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_reliance_snapshot_updated ON subject_reliance_snapshot(updated_at DESC);
COMMENT ON TABLE subject_reliance_snapshot IS 'v2.7: Last reliance level per subject for AHA trust progress. No org id.';

-- Stability snapshot: last stability score per subject for stability_improved
CREATE TABLE IF NOT EXISTS subject_stability_snapshot (
  subject_hash TEXT PRIMARY KEY,
  stability_score REAL NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_stability_snapshot_updated ON subject_stability_snapshot(updated_at DESC);
COMMENT ON TABLE subject_stability_snapshot IS 'v2.7: Last stability score per subject for AHA stability_improved. No org id.';

ALTER TABLE subject_reliance_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_reliance_snapshot" ON subject_reliance_snapshot
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE subject_stability_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_stability_snapshot" ON subject_stability_snapshot
  FOR ALL TO service_role USING (true) WITH CHECK (true);
