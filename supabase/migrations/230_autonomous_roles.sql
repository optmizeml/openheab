-- AOR — Autonomous Operational Roles. Role memory per subject/org/action_family (hashes only).

CREATE TABLE IF NOT EXISTS subject_role_memory (
  subject_hash TEXT NOT NULL,
  org_id_hash TEXT NOT NULL,
  action_family TEXT NOT NULL,
  executions INT NOT NULL DEFAULT 0,
  confirmations INT NOT NULL DEFAULT 0,
  conflicts INT NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  role TEXT NULL CHECK (role IN ('executor', 'confirmer', 'observer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (subject_hash, org_id_hash, action_family)
);

CREATE INDEX IF NOT EXISTS idx_subject_role_memory_subject_family
  ON subject_role_memory(subject_hash, action_family);

CREATE INDEX IF NOT EXISTS idx_subject_role_memory_subject_seen
  ON subject_role_memory(subject_hash, last_seen_at DESC);

COMMENT ON TABLE subject_role_memory IS 'AOR: behavioral role memory. No org identifiers — only hashes.';

ALTER TABLE subject_role_memory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_role_memory" ON subject_role_memory
  FOR ALL TO service_role USING (true) WITH CHECK (true);
