-- ExecutionOS v2 — Subject Profiles (Vertical Mode). Deterministic profile lookup.

CREATE TABLE IF NOT EXISTS subject_profiles (
  subject_hash TEXT PRIMARY KEY,
  profile_type TEXT NOT NULL
    CHECK (profile_type IN ('payments_profile', 'subscription_profile', 'logistics_profile', 'support_profile')),
  economic_weight NUMERIC NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_profiles_type ON subject_profiles(profile_type);

COMMENT ON TABLE subject_profiles IS 'v2: Subject profile determines allowed event types, relation rules, action families, policy thresholds. Deterministic lookup.';
COMMENT ON COLUMN subject_profiles.economic_weight IS 'Relative economic importance (0-1). Never expose raw financial data.';

ALTER TABLE subject_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_profiles" ON subject_profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);
