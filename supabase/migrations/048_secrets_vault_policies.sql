-- Secrets Vault + Permission Policies Tables
-- PHASE 21: Secrets Vault + Permission Policy Engine

-- Secrets Vault
CREATE TABLE IF NOT EXISTS secrets_vault (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  value TEXT NOT NULL, -- Encrypted
  type TEXT NOT NULL CHECK (type IN ('api_key', 'password', 'token', 'credential', 'other')),
  description TEXT,
  tags JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  last_accessed_at TIMESTAMPTZ,
  UNIQUE(user_id, name)
);

-- Audit Logs (with tamper-evident hashes)
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  metadata JSONB,
  hash TEXT NOT NULL, -- SHA256 hash of event
  previous_hash TEXT, -- Hash of previous event (for chaining)
  chain_hash TEXT NOT NULL, -- Hash of entire chain
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Permissions
CREATE TABLE IF NOT EXISTS user_permissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  conditions JSONB,
  granted BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Roles
CREATE TABLE IF NOT EXISTS user_roles (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  assigned_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, role)
);

-- Role Policies
CREATE TABLE IF NOT EXISTS role_policies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  role TEXT NOT NULL,
  rules JSONB NOT NULL, -- Array of PolicyRule
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Policies
CREATE TABLE IF NOT EXISTS policies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  rules JSONB NOT NULL, -- Array of PolicyRule
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_secrets_vault_user_id ON secrets_vault(user_id);
CREATE INDEX IF NOT EXISTS idx_secrets_vault_name ON secrets_vault(name);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_hash ON audit_logs(hash);
CREATE INDEX IF NOT EXISTS idx_audit_logs_chain_hash ON audit_logs(chain_hash);
CREATE INDEX IF NOT EXISTS idx_user_permissions_user_id ON user_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_permissions_action_resource ON user_permissions(action, resource);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role);
CREATE INDEX IF NOT EXISTS idx_role_policies_role ON role_policies(role);

-- RLS Policies
ALTER TABLE secrets_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own secrets"
  ON secrets_vault FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own secrets"
  ON secrets_vault FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own secrets"
  ON secrets_vault FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can delete their own secrets"
  ON secrets_vault FOR DELETE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own audit logs"
  ON audit_logs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "System can create audit logs"
  ON audit_logs FOR INSERT
  WITH CHECK (true); -- System inserts

CREATE POLICY "Users can view their own permissions"
  ON user_permissions FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Admins can manage permissions"
  ON user_permissions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()::text
      AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Users can view their own roles"
  ON user_roles FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Admins can manage roles"
  ON user_roles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()::text
      AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Users can view role policies"
  ON role_policies FOR SELECT
  USING (true); -- Public read

CREATE POLICY "Admins can manage role policies"
  ON role_policies FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()::text
      AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Users can view policies"
  ON policies FOR SELECT
  USING (true); -- Public read

CREATE POLICY "Admins can manage policies"
  ON policies FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()::text
      AND user_roles.role = 'admin'
    )
  );

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_secrets_vault_updated_at ON secrets_vault;
CREATE TRIGGER update_secrets_vault_updated_at
  BEFORE UPDATE ON secrets_vault
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_role_policies_updated_at ON role_policies;
CREATE TRIGGER update_role_policies_updated_at
  BEFORE UPDATE ON role_policies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_policies_updated_at ON policies;
CREATE TRIGGER update_policies_updated_at
  BEFORE UPDATE ON policies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

COMMENT ON TABLE secrets_vault IS 'Encrypted secrets vault per user';
COMMENT ON TABLE audit_logs IS 'Tamper-evident audit logs with hash chains';
COMMENT ON TABLE user_permissions IS 'User-level permissions';
COMMENT ON TABLE user_roles IS 'User role assignments';
COMMENT ON TABLE role_policies IS 'Role-based permission policies';
COMMENT ON TABLE policies IS 'Named permission policies';
