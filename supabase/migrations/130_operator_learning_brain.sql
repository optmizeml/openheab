-- OPERATOR LEARNING BRAIN
-- Skills from verified runs: reusable strategy bundles per goalType + authFamilyKey/domain.
-- No secrets; redacted + policy-safe only.

-- operator_skills: reusable strategy bundle per scope/authFamilyKey/goalType
CREATE TABLE IF NOT EXISTS operator_skills (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  scope TEXT NOT NULL CHECK (scope IN ('user', 'org', 'global')),
  auth_family_key TEXT NOT NULL,
  domain_fingerprint TEXT NOT NULL DEFAULT '', -- hashed or normalized; empty for global
  goal_type TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'shadow', 'disabled', 'degraded')),
  reliability_score DECIMAL(3, 2) NOT NULL DEFAULT 0 CHECK (reliability_score >= 0 AND reliability_score <= 1),
  sample_size INTEGER NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  skill_json JSONB NOT NULL DEFAULT '{}',
  previous_skill_json JSONB,
  previous_version INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_skills_lookup ON operator_skills(scope, auth_family_key, goal_type) WHERE status IN ('active', 'shadow');
CREATE INDEX IF NOT EXISTS idx_operator_skills_user ON operator_skills(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_operator_skills_reliability ON operator_skills(reliability_score DESC) WHERE status = 'active';

-- skill_runs: outcome per run using a skill
CREATE TABLE IF NOT EXISTS skill_runs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  skill_id TEXT NOT NULL REFERENCES operator_skills(id) ON DELETE CASCADE,
  run_id UUID NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('success', 'failed', 'blocked')),
  used_fallback BOOLEAN NOT NULL DEFAULT false,
  verify_class_count INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skill_runs_skill ON skill_runs(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_runs_created ON skill_runs(skill_id, created_at DESC);

-- skill_regressions: detected regression + rollback
CREATE TABLE IF NOT EXISTS skill_regressions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  skill_id TEXT NOT NULL REFERENCES operator_skills(id) ON DELETE CASCADE,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL,
  rollback_to_version INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skill_regressions_skill ON skill_regressions(skill_id);

-- Case feedback: mark when learning was applied (skill improved from this case)
ALTER TABLE persistent_cases ADD COLUMN IF NOT EXISTS skill_improved BOOLEAN NOT NULL DEFAULT false;

-- RLS
ALTER TABLE operator_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE skill_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE skill_regressions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own and global skills" ON operator_skills FOR SELECT USING (
  scope = 'global' OR user_id = auth.uid()
);
CREATE POLICY "Users manage own skills" ON operator_skills FOR ALL USING (user_id = auth.uid());
CREATE POLICY "System skill_runs" ON skill_runs FOR ALL USING (true);
CREATE POLICY "System skill_regressions" ON skill_regressions FOR ALL USING (true);

-- Trigger
CREATE TRIGGER update_operator_skills_updated_at
  BEFORE UPDATE ON operator_skills FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
