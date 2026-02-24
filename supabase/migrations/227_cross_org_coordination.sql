-- Cross-Organization Delegated Coordination (CODC)
-- No PII, no org identifiers; coordination via hashed subject and org IDs.

CREATE TABLE IF NOT EXISTS cross_org_subjects (
  subject_hash TEXT PRIMARY KEY,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  coordination_level TEXT NOT NULL DEFAULT 'isolated'
    CHECK (coordination_level IN ('isolated', 'observed', 'aligned', 'synchronized')),
  org_count INTEGER NOT NULL DEFAULT 1,
  recent_conflict_count INTEGER NOT NULL DEFAULT 0,
  recent_confirmation_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cross_org_subjects_coordination ON cross_org_subjects(coordination_level) WHERE coordination_level != 'isolated';
CREATE INDEX IF NOT EXISTS idx_cross_org_subjects_activity ON cross_org_subjects(last_activity_at DESC);

COMMENT ON TABLE cross_org_subjects IS 'CODC: shared subject coordination index. subject_hash = sha256(subject_type + subject_fingerprint). No PII, no org IDs.';

CREATE TABLE IF NOT EXISTS cross_org_participants (
  subject_hash TEXT NOT NULL REFERENCES cross_org_subjects(subject_hash) ON DELETE CASCADE,
  organization_id_hash TEXT NOT NULL,
  behavior_mode_snapshot TEXT NOT NULL DEFAULT 'observe'
    CHECK (behavior_mode_snapshot IN ('observe', 'assist', 'rely', 'delegate')),
  last_confirmation_at TIMESTAMPTZ NULL,
  last_conflict_at TIMESTAMPTZ NULL,
  confidence_score FLOAT NOT NULL DEFAULT 0.5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (subject_hash, organization_id_hash)
);

CREATE INDEX IF NOT EXISTS idx_cross_org_participants_subject ON cross_org_participants(subject_hash);
CREATE INDEX IF NOT EXISTS idx_cross_org_participants_confirmation ON cross_org_participants(subject_hash, last_confirmation_at DESC) WHERE last_confirmation_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cross_org_participants_conflict ON cross_org_participants(subject_hash, last_conflict_at DESC) WHERE last_conflict_at IS NOT NULL;

COMMENT ON TABLE cross_org_participants IS 'CODC: session participation. organization_id_hash = sha256(organization_id). Never stores actual org IDs.';

ALTER TABLE cross_org_subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_cross_org_subjects" ON cross_org_subjects FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE cross_org_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_cross_org_participants" ON cross_org_participants FOR ALL TO service_role USING (true) WITH CHECK (true);
