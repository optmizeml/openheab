-- OLT — Operational Liability Transfer. Reliance memory per subject (append-only history).

CREATE TABLE IF NOT EXISTS reliance_subjects (
  subject_hash TEXT PRIMARY KEY,
  confirmations INT NOT NULL DEFAULT 0,
  conflicts INT NOT NULL DEFAULT 0,
  last_confirmation_at TIMESTAMPTZ NULL,
  last_conflict_at TIMESTAMPTZ NULL,
  reliability_score REAL NOT NULL DEFAULT 0,
  reliance_level TEXT NOT NULL DEFAULT 'verify'
    CHECK (reliance_level IN ('verify', 'consistent', 'reliable', 'trusted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_subjects_level ON reliance_subjects(reliance_level);
CREATE INDEX IF NOT EXISTS idx_reliance_subjects_last_confirmation ON reliance_subjects(last_confirmation_at DESC);

COMMENT ON TABLE reliance_subjects IS 'OLT: operational reliance memory. No org identity. Deterministic scoring.';

ALTER TABLE reliance_subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_reliance_subjects" ON reliance_subjects
  FOR ALL TO service_role USING (true) WITH CHECK (true);
