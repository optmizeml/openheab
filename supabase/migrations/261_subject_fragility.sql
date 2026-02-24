-- ExecutionOS V4 — Subject fragility. Internal only. Never publicly exposed by default.

CREATE TABLE IF NOT EXISTS subject_fragility (
  subject_hash TEXT PRIMARY KEY,
  fragility_score NUMERIC NOT NULL DEFAULT 0,
  drift_count_30d INTEGER NOT NULL DEFAULT 0,
  conflict_rate NUMERIC NOT NULL DEFAULT 0,
  approval_frequency NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_fragility_score ON subject_fragility(fragility_score DESC);

COMMENT ON TABLE subject_fragility IS 'V4: Internal fragility scoring. Used for observer cadence and contract suggestions.';

ALTER TABLE subject_fragility ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_fragility" ON subject_fragility FOR ALL TO service_role USING (true) WITH CHECK (true);
