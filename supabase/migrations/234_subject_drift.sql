-- ExecutionOS v2 — Subject Drift Detection. Append-only; deterministic drift state.

CREATE TABLE IF NOT EXISTS subject_drift (
  subject_hash TEXT PRIMARY KEY,
  drift_status TEXT NOT NULL DEFAULT 'aligned'
    CHECK (drift_status IN ('aligned', 'lagging', 'diverged')),
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  missing_expected_events INT NOT NULL DEFAULT 0,
  causal_break_detected BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_drift_status ON subject_drift(drift_status);
CREATE INDEX IF NOT EXISTS idx_subject_drift_last_checked ON subject_drift(last_checked_at DESC);

COMMENT ON TABLE subject_drift IS 'v2: Drift detection. lagging = missing expected transitions; diverged = conflicting causal branches.';

ALTER TABLE subject_drift ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_drift" ON subject_drift
  FOR ALL TO service_role USING (true) WITH CHECK (true);
