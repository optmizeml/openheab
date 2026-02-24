-- Phase 42: Execution scopes — permission + consent (no execution without enabled scope)

CREATE TABLE IF NOT EXISTS execution_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  scope_key TEXT NOT NULL,
  description TEXT,
  allowed_planes TEXT[] NOT NULL DEFAULT '{}',
  allowed_action_keys TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, scope_key)
);

CREATE INDEX IF NOT EXISTS idx_execution_scopes_org ON execution_scopes(org_id);

CREATE TABLE IF NOT EXISTS connection_scope_bindings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  scope_id UUID NOT NULL REFERENCES execution_scopes(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(connection_id, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_connection_scope_bindings_connection ON connection_scope_bindings(connection_id);
CREATE INDEX IF NOT EXISTS idx_connection_scope_bindings_scope ON connection_scope_bindings(scope_id);

CREATE TABLE IF NOT EXISTS device_scope_bindings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  organization_id UUID NOT NULL,
  scope_id UUID NOT NULL REFERENCES execution_scopes(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  is_runtime BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, device_id, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_device_scope_bindings_device ON device_scope_bindings(organization_id, device_id);
CREATE INDEX IF NOT EXISTS idx_device_scope_bindings_scope ON device_scope_bindings(scope_id);

ALTER TABLE execution_scopes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_scopes" ON execution_scopes;
CREATE POLICY "Service role execution_scopes" ON execution_scopes FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE connection_scope_bindings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role connection_scope_bindings" ON connection_scope_bindings;
CREATE POLICY "Service role connection_scope_bindings" ON connection_scope_bindings FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE device_scope_bindings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role device_scope_bindings" ON device_scope_bindings;
CREATE POLICY "Service role device_scope_bindings" ON device_scope_bindings FOR ALL TO service_role USING (true) WITH CHECK (true);
