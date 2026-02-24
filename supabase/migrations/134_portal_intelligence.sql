-- UNIVERSAL PORTAL INTELLIGENCE LAYER (UPIL)
-- Global coverage network: learn per-internet, not per-user.

-- ========== SECTION 1: PORTAL BLUEPRINT MODEL ==========
CREATE TABLE IF NOT EXISTS portal_blueprints (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_family_key TEXT NOT NULL,
  domain_fingerprint TEXT NOT NULL,
  site_category TEXT NOT NULL CHECK (site_category IN ('billing_portal', 'saas_dashboard', 'ecommerce', 'government', 'utility', 'banking_like')),
  confidence_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence_score >= 0 AND confidence_score <= 1),
  reliability_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (reliability_score >= 0 AND reliability_score <= 1),
  sample_size INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  previous_version_id TEXT REFERENCES portal_blueprints(id),
  last_validated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(auth_family_key, domain_fingerprint, version)
);

CREATE INDEX IF NOT EXISTS idx_portal_blueprints_family ON portal_blueprints(auth_family_key);
CREATE INDEX IF NOT EXISTS idx_portal_blueprints_category ON portal_blueprints(site_category);
CREATE INDEX IF NOT EXISTS idx_portal_blueprints_reliability ON portal_blueprints(reliability_score DESC);
CREATE INDEX IF NOT EXISTS idx_portal_blueprints_confidence ON portal_blueprints(confidence_score DESC);

CREATE TABLE IF NOT EXISTS portal_routes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  blueprint_id TEXT NOT NULL REFERENCES portal_blueprints(id) ON DELETE CASCADE,
  goal_type TEXT NOT NULL,
  route_signature_hash TEXT NOT NULL,
  nav_patterns_json JSONB NOT NULL DEFAULT '[]',
  landmark_sequence_json JSONB NOT NULL DEFAULT '[]',
  success_rate DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (success_rate >= 0 AND success_rate <= 1),
  avg_steps DECIMAL(5, 2),
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(blueprint_id, goal_type, route_signature_hash)
);

CREATE INDEX IF NOT EXISTS idx_portal_routes_blueprint ON portal_routes(blueprint_id);
CREATE INDEX IF NOT EXISTS idx_portal_routes_goal ON portal_routes(goal_type);
CREATE INDEX IF NOT EXISTS idx_portal_routes_success ON portal_routes(success_rate DESC);

CREATE TABLE IF NOT EXISTS portal_verifiers (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  blueprint_id TEXT NOT NULL REFERENCES portal_blueprints(id) ON DELETE CASCADE,
  goal_type TEXT NOT NULL,
  independence_classes_json JSONB NOT NULL DEFAULT '[]',
  signals_json JSONB NOT NULL DEFAULT '[]',
  reliability_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (reliability_score >= 0 AND reliability_score <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(blueprint_id, goal_type)
);

CREATE INDEX IF NOT EXISTS idx_portal_verifiers_blueprint ON portal_verifiers(blueprint_id);
CREATE INDEX IF NOT EXISTS idx_portal_verifiers_goal ON portal_verifiers(goal_type);

CREATE TABLE IF NOT EXISTS portal_recovery_patterns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  blueprint_id TEXT NOT NULL REFERENCES portal_blueprints(id) ON DELETE CASCADE,
  blocker_type TEXT NOT NULL CHECK (blocker_type IN ('captcha', 'login_loop', 'modal', 'workspace', 'timeout')),
  resolution_strategy_json JSONB NOT NULL DEFAULT '{}',
  success_rate DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (success_rate >= 0 AND success_rate <= 1),
  sample_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(blueprint_id, blocker_type)
);

CREATE INDEX IF NOT EXISTS idx_portal_recovery_blueprint ON portal_recovery_patterns(blueprint_id);
CREATE INDEX IF NOT EXISTS idx_portal_recovery_blocker ON portal_recovery_patterns(blocker_type);

CREATE TABLE IF NOT EXISTS portal_capabilities (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  blueprint_id TEXT NOT NULL REFERENCES portal_blueprints(id) ON DELETE CASCADE,
  supported_goals_json JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(blueprint_id)
);

CREATE INDEX IF NOT EXISTS idx_portal_capabilities_blueprint ON portal_capabilities(blueprint_id);

-- ========== SECTION 7: COVERAGE METRIC ==========
CREATE TABLE IF NOT EXISTS coverage_stats (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  total_domains_seen INTEGER NOT NULL DEFAULT 0,
  total_domains_operable INTEGER NOT NULL DEFAULT 0,
  avg_attempts_to_success DECIMAL(5, 2),
  zero_touch_success_rate DECIMAL(3, 2) CHECK (zero_touch_success_rate >= 0 AND zero_touch_success_rate <= 1),
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS
ALTER TABLE portal_blueprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_verifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_recovery_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE coverage_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System portal_blueprints" ON portal_blueprints FOR ALL USING (true);
CREATE POLICY "System portal_routes" ON portal_routes FOR ALL USING (true);
CREATE POLICY "System portal_verifiers" ON portal_verifiers FOR ALL USING (true);
CREATE POLICY "System portal_recovery_patterns" ON portal_recovery_patterns FOR ALL USING (true);
CREATE POLICY "System portal_capabilities" ON portal_capabilities FOR ALL USING (true);
CREATE POLICY "System coverage_stats" ON coverage_stats FOR ALL USING (true);

-- Triggers
CREATE TRIGGER update_portal_blueprints_updated_at
  BEFORE UPDATE ON portal_blueprints FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_portal_routes_updated_at
  BEFORE UPDATE ON portal_routes FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_portal_verifiers_updated_at
  BEFORE UPDATE ON portal_verifiers FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_portal_recovery_patterns_updated_at
  BEFORE UPDATE ON portal_recovery_patterns FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_portal_capabilities_updated_at
  BEFORE UPDATE ON portal_capabilities FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
