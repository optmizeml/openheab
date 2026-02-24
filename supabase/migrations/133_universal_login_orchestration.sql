-- UNIVERSAL LOGIN ORCHESTRATION + SITE COVERAGE
-- Auth playbooks, entry points, auth family graph, workspace selection.

-- ========== SECTION 1.1: AUTH SURFACES & ENTRY POINTS ==========
CREATE TABLE IF NOT EXISTS auth_surfaces (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_family_key TEXT NOT NULL,
  domain_fingerprint TEXT NOT NULL,
  surface_type TEXT NOT NULL CHECK (surface_type IN ('direct_login', 'sso', 'magic_link', 'oauth', 'workspace_selector')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(auth_family_key, domain_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_auth_surfaces_family ON auth_surfaces(auth_family_key);
CREATE INDEX IF NOT EXISTS idx_auth_surfaces_type ON auth_surfaces(surface_type);

CREATE TABLE IF NOT EXISTS auth_entry_points (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_surface_id TEXT NOT NULL REFERENCES auth_surfaces(id) ON DELETE CASCADE,
  url_hint TEXT,
  path_hint TEXT NOT NULL,
  label_hints JSONB DEFAULT '[]',
  method_hints JSONB DEFAULT '[]',
  success_rate DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (success_rate >= 0 AND success_rate <= 1),
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_entry_points_surface ON auth_entry_points(auth_surface_id);
CREATE INDEX IF NOT EXISTS idx_auth_entry_points_success ON auth_entry_points(success_rate DESC);

-- ========== SECTION 2.1: AUTH FAMILY GRAPH ==========
CREATE TABLE IF NOT EXISTS auth_family_graph (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_family_key TEXT NOT NULL,
  related_domain_fingerprint TEXT NOT NULL,
  relation_type TEXT NOT NULL CHECK (relation_type IN ('provider', 'customer_portal', 'workspace')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(auth_family_key, related_domain_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_auth_family_graph_family ON auth_family_graph(auth_family_key);
CREATE INDEX IF NOT EXISTS idx_auth_family_graph_related ON auth_family_graph(related_domain_fingerprint);

-- ========== WORKSPACE SELECTION ==========
CREATE TABLE IF NOT EXISTS workspace_selections (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_surface_id TEXT NOT NULL REFERENCES auth_surfaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL,
  workspace_name TEXT,
  selected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(auth_surface_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_workspace_selections_surface ON workspace_selections(auth_surface_id);
CREATE INDEX IF NOT EXISTS idx_workspace_selections_user ON workspace_selections(user_id);

-- RLS
ALTER TABLE auth_surfaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_entry_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_family_graph ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_selections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System auth_surfaces" ON auth_surfaces FOR ALL USING (true);
CREATE POLICY "System auth_entry_points" ON auth_entry_points FOR ALL USING (true);
CREATE POLICY "System auth_family_graph" ON auth_family_graph FOR ALL USING (true);
CREATE POLICY "Users own workspace_selections" ON workspace_selections FOR ALL USING (auth.uid() = user_id);

-- Triggers
CREATE TRIGGER update_auth_surfaces_updated_at
  BEFORE UPDATE ON auth_surfaces FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_auth_entry_points_updated_at
  BEFORE UPDATE ON auth_entry_points FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_auth_family_graph_updated_at
  BEFORE UPDATE ON auth_family_graph FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
