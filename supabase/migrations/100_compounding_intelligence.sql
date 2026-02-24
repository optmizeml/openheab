/**
 * COMPOUNDING INTELLIGENCE MOAT
 * 
 * Every run permanently improves the system's ability to handle the world
 * ExecutionOS gets better at the internet itself — not just tasks
 */

-- PHASE 1: Interaction Memory
CREATE TABLE IF NOT EXISTS site_interaction_patterns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain TEXT NOT NULL,
  goal_type TEXT NOT NULL,
  successful_actions JSONB NOT NULL DEFAULT '[]',
  failed_actions JSONB NOT NULL DEFAULT '[]',
  selector_hints JSONB NOT NULL DEFAULT '[]',
  navigation_paths JSONB NOT NULL DEFAULT '[]',
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confidence_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence_score >= 0 AND confidence_score <= 1),
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(domain, goal_type)
);

CREATE INDEX IF NOT EXISTS idx_site_patterns_domain ON site_interaction_patterns(domain);
CREATE INDEX IF NOT EXISTS idx_site_patterns_goal_type ON site_interaction_patterns(goal_type);
CREATE INDEX IF NOT EXISTS idx_site_patterns_confidence ON site_interaction_patterns(confidence_score DESC);
CREATE INDEX IF NOT EXISTS idx_site_patterns_last_verified ON site_interaction_patterns(last_verified_at DESC);

-- RLS Policies
ALTER TABLE site_interaction_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage patterns"
  ON site_interaction_patterns FOR ALL
  USING (true);

-- PHASE 2: Layout Change Detection
CREATE TABLE IF NOT EXISTS site_layout_versions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain TEXT NOT NULL,
  layout_hash TEXT NOT NULL,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  change_type TEXT NOT NULL CHECK (change_type IN ('minor', 'major')),
  breakage_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
  is_unstable BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(domain, layout_hash)
);

CREATE INDEX IF NOT EXISTS idx_layout_versions_domain ON site_layout_versions(domain);
CREATE INDEX IF NOT EXISTS idx_layout_versions_unstable ON site_layout_versions(is_unstable);
CREATE INDEX IF NOT EXISTS idx_layout_versions_last_seen ON site_layout_versions(last_seen DESC);

-- RLS Policies
ALTER TABLE site_layout_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage layout versions"
  ON site_layout_versions FOR ALL
  USING (true);

-- PHASE 3: Execution Strategies
CREATE TABLE IF NOT EXISTS execution_strategies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain TEXT,
  goal_type TEXT NOT NULL,
  strategy_type TEXT NOT NULL CHECK (strategy_type IN ('deterministic_selectors', 'semantic_navigation', 'search_fallback', 'support_contact_fallback', 'human_assist')),
  success_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
  usage_count INTEGER NOT NULL DEFAULT 0,
  last_success_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_strategies_domain ON execution_strategies(domain);
CREATE INDEX IF NOT EXISTS idx_strategies_goal_type ON execution_strategies(goal_type);
CREATE INDEX IF NOT EXISTS idx_strategies_success_rate ON execution_strategies(success_rate DESC);

-- RLS Policies
ALTER TABLE execution_strategies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage strategies"
  ON execution_strategies FOR ALL
  USING (true);

-- PHASE 4: Cross-Domain Pattern Library
CREATE TABLE IF NOT EXISTS pattern_library (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  pattern_type TEXT NOT NULL CHECK (pattern_type IN ('billing_page', 'cancel_flow', 'invoice_download', 'support_request', 'subscription_management')),
  keywords JSONB NOT NULL DEFAULT '[]',
  selectors JSONB NOT NULL DEFAULT '[]',
  navigation_hints JSONB NOT NULL DEFAULT '[]',
  success_count INTEGER NOT NULL DEFAULT 0,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  confidence_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5,
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pattern_library_type ON pattern_library(pattern_type);
CREATE INDEX IF NOT EXISTS idx_pattern_library_confidence ON pattern_library(confidence_score DESC);

-- RLS Policies
ALTER TABLE pattern_library ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage pattern library"
  ON pattern_library FOR ALL
  USING (true);

-- PHASE 7: Universal Skills
CREATE TABLE IF NOT EXISTS universal_skills (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  skill_name TEXT NOT NULL UNIQUE,
  skill_type TEXT NOT NULL CHECK (skill_type IN ('cancel_subscription', 'download_invoice', 'submit_support_request', 'update_payment_method', 'view_billing_history')),
  pattern_ids TEXT[] NOT NULL DEFAULT '{}',
  success_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
  domain_count INTEGER NOT NULL DEFAULT 0,
  usage_count INTEGER NOT NULL DEFAULT 0,
  promoted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_universal_skills_type ON universal_skills(skill_type);
CREATE INDEX IF NOT EXISTS idx_universal_skills_success_rate ON universal_skills(success_rate DESC);

-- RLS Policies
ALTER TABLE universal_skills ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage universal skills"
  ON universal_skills FOR ALL
  USING (true);
