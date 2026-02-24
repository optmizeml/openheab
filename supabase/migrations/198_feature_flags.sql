-- Feature Flags & Rollout Engine
-- v1.10.1 Controlled Rollout Mode

CREATE TABLE IF NOT EXISTS feature_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  description TEXT,
  enabled_globally BOOLEAN NOT NULL DEFAULT false,
  rollout_percentage INTEGER NOT NULL DEFAULT 0 CHECK (rollout_percentage >= 0 AND rollout_percentage <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feature_flags_key ON feature_flags(key);

CREATE TABLE IF NOT EXISTS org_feature_overrides (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL REFERENCES feature_flags(key) ON DELETE CASCADE,
  forced_enabled BOOLEAN, -- NULL = use rollout logic, true/false = override
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, feature_key)
);

CREATE INDEX IF NOT EXISTS idx_org_feature_overrides_org ON org_feature_overrides(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_feature_overrides_feature ON org_feature_overrides(feature_key);

-- RLS Policies
ALTER TABLE feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_feature_overrides ENABLE ROW LEVEL SECURITY;

-- Service role has full access
CREATE POLICY "service_role_full_access_feature_flags" ON feature_flags
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "service_role_full_access_org_overrides" ON org_feature_overrides
  FOR ALL USING (auth.role() = 'service_role');

-- Org members can read overrides for their org
CREATE POLICY "org_members_read_overrides" ON org_feature_overrides
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );

-- Initialize risky feature flags (all OFF by default)
INSERT INTO feature_flags (key, description, enabled_globally, rollout_percentage) VALUES
  ('autopilot_mode', 'Autopilot execution mode', false, 0),
  ('skill_library_execution', 'Skill library execution', false, 0),
  ('mirror_worker_strict_mode', 'Mirror worker strict mode enforcement', false, 0),
  ('delegated_behavior_mode', 'Delegated behavior mode', false, 0),
  ('cross_org_preconfirmation', 'Cross-org preconfirmation', false, 0)
ON CONFLICT (key) DO NOTHING;
