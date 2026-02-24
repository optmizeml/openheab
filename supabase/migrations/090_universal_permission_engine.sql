-- PHASE 7: Universal Permission Engine + Multi-Account Identity Vault
-- Enables "act-as-user" digital operator with permissioned execution across apps/accounts

-- ============================================================================
-- IDENTITIES: Multi-account identity management
-- ============================================================================

-- User identities (e.g., "Work", "Personal", "Client A")
CREATE TABLE IF NOT EXISTS public.identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL, -- "Work", "Personal", "Client A"
  is_default BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB DEFAULT '{}', -- Additional identity context
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, label)
);

CREATE INDEX idx_identities_user_id ON public.identities(user_id);
CREATE INDEX idx_identities_default ON public.identities(user_id, is_default) WHERE is_default = true;

-- Ensure only one default identity per user
CREATE UNIQUE INDEX idx_identities_one_default_per_user ON public.identities(user_id) WHERE is_default = true;

-- ============================================================================
-- CONNECTED ACCOUNTS: Provider accounts linked to identities
-- ============================================================================

-- Connected accounts (Gmail, Slack, etc.) linked to identities
CREATE TABLE IF NOT EXISTS public.connected_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'gmail', 'slack', 'notion', 'stripe', 'shopify', etc.
  account_label TEXT NOT NULL, -- "work@gmail.com", "Main Slack Workspace"
  external_account_id TEXT NOT NULL, -- Provider's account ID (email, workspace ID, etc.)
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error', 'expired')),
  scopes TEXT[] DEFAULT '[]', -- OAuth scopes granted
  last_sync_at TIMESTAMPTZ,
  error_message TEXT,
  metadata JSONB DEFAULT '{}', -- Provider-specific metadata
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(identity_id, provider, external_account_id)
);

CREATE INDEX idx_connected_accounts_identity_id ON public.connected_accounts(identity_id);
CREATE INDEX idx_connected_accounts_provider ON public.connected_accounts(provider);
CREATE INDEX idx_connected_accounts_status ON public.connected_accounts(status);

-- ============================================================================
-- ACCOUNT TOKENS: Encrypted OAuth tokens for connected accounts
-- ============================================================================

-- Encrypted OAuth tokens (access + refresh) for connected accounts
CREATE TABLE IF NOT EXISTS public.account_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connected_account_id UUID NOT NULL REFERENCES public.connected_accounts(id) ON DELETE CASCADE,
  encrypted_access_token TEXT NOT NULL, -- Encrypted access token
  encrypted_refresh_token TEXT, -- Encrypted refresh token (if available)
  expires_at TIMESTAMPTZ, -- When access token expires
  token_type TEXT DEFAULT 'Bearer',
  scope TEXT, -- Token scope
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(connected_account_id)
);

CREATE INDEX idx_account_tokens_connected_account_id ON public.account_tokens(connected_account_id);
CREATE INDEX idx_account_tokens_expires_at ON public.account_tokens(expires_at) WHERE expires_at IS NOT NULL;

-- ============================================================================
-- PERMISSIONS GRANTS: Universal permission system
-- ============================================================================

-- Universal permission grants (replaces/enhances existing permission_grants)
CREATE TABLE IF NOT EXISTS public.permissions_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'gmail', 'slack', 'browser', 'generic'
  permission TEXT NOT NULL CHECK (permission IN ('READ', 'WRITE', 'SEND', 'SUBMIT', 'PAY', 'ADMIN')),
  scope_json JSONB NOT NULL DEFAULT '{}', -- {service, account, workspace, thread, task, timeWindow, rateLimits}
  expires_at TIMESTAMPTZ, -- NULL = permanent until revoked
  rate_limit_json JSONB DEFAULT '{}', -- {maxPerHour, maxPerDay, maxPerMonth}
  granted_by TEXT NOT NULL DEFAULT 'user' CHECK (granted_by IN ('user', 'preset', 'system', 'admin')),
  preset_name TEXT, -- 'minimal', 'recommended', 'power' if granted via preset
  is_temporary BOOLEAN NOT NULL DEFAULT false, -- "Just this once" grants
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  UNIQUE(identity_id, provider, permission, scope_json) -- Prevent duplicate grants
);

CREATE INDEX idx_permissions_grants_identity_id ON public.permissions_grants(identity_id);
CREATE INDEX idx_permissions_grants_provider ON public.permissions_grants(provider);
CREATE INDEX idx_permissions_grants_permission ON public.permissions_grants(permission);
CREATE INDEX idx_permissions_grants_expires_at ON public.permissions_grants(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX idx_permissions_grants_active ON public.permissions_grants(identity_id, provider, permission) WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW());

-- ============================================================================
-- EXECUTION PROOFS: Proof bundles for all external actions
-- ============================================================================

-- Execution proofs (proof bundles) for all external actions
CREATE TABLE IF NOT EXISTS public.execution_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID, -- Reference to execution_runs if available
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'gmail', 'slack', 'browser', etc.
  action TEXT NOT NULL, -- 'email.send', 'calendar.create', 'browser.submit_form', etc.
  proof_json JSONB NOT NULL, -- {id, screenshot, link, receipt, metadata}
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_execution_proofs_run_id ON public.execution_proofs(run_id);
CREATE INDEX IF NOT EXISTS idx_execution_proofs_identity_id ON public.execution_proofs(identity_id);
CREATE INDEX IF NOT EXISTS idx_execution_proofs_provider ON public.execution_proofs(provider);
CREATE INDEX IF NOT EXISTS idx_execution_proofs_created_at ON public.execution_proofs(created_at);

-- ============================================================================
-- BROWSER SESSIONS: Chrome extension authenticated sessions
-- ============================================================================

-- Browser sessions for Chrome extension authenticated operator
CREATE TABLE IF NOT EXISTS public.browser_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL, -- Chrome extension device ID
  pairing_code TEXT NOT NULL UNIQUE, -- One-time pairing code
  pairing_code_expires_at TIMESTAMPTZ NOT NULL, -- Pairing code expiration
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paired', 'active', 'disconnected', 'expired')),
  last_seen_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}', -- Browser/device metadata
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(identity_id, device_id)
);

CREATE INDEX idx_browser_sessions_identity_id ON public.browser_sessions(identity_id);
CREATE INDEX idx_browser_sessions_device_id ON public.browser_sessions(device_id);
CREATE INDEX idx_browser_sessions_pairing_code ON public.browser_sessions(pairing_code);
CREATE INDEX idx_browser_sessions_status ON public.browser_sessions(status);
CREATE INDEX idx_browser_sessions_expired_codes ON public.browser_sessions(pairing_code_expires_at) WHERE status = 'pending';

-- ============================================================================
-- BROWSER TASKS: Tasks sent to Chrome extension
-- ============================================================================

-- Browser tasks queue for Chrome extension execution
CREATE TABLE IF NOT EXISTS public.browser_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  browser_session_id UUID REFERENCES public.browser_sessions(id) ON DELETE SET NULL,
  url TEXT NOT NULL,
  steps JSONB NOT NULL, -- Array of browser action steps
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  idempotency_key TEXT UNIQUE, -- Prevent duplicate task execution
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'queued', 'executing', 'awaiting_approval', 'approved', 'completed', 'failed', 'cancelled')),
  result_json JSONB, -- Execution result
  proof_json JSONB, -- Screenshots + DOM snapshots
  error_message TEXT,
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_browser_tasks_identity_id ON public.browser_tasks(identity_id);
CREATE INDEX IF NOT EXISTS idx_browser_tasks_session_id ON public.browser_tasks(browser_session_id);
CREATE INDEX IF NOT EXISTS idx_browser_tasks_status ON public.browser_tasks(status);
CREATE INDEX IF NOT EXISTS idx_browser_tasks_idempotency_key ON public.browser_tasks(idempotency_key);

-- ============================================================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connected_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.execution_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browser_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browser_tasks ENABLE ROW LEVEL SECURITY;

-- Identities: Users can only access their own identities
CREATE POLICY "Users can view own identities"
  ON public.identities FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own identities"
  ON public.identities FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own identities"
  ON public.identities FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own identities"
  ON public.identities FOR DELETE
  USING (auth.uid() = user_id);

-- Connected Accounts: Users can only access accounts for their identities
CREATE POLICY "Users can view own connected accounts"
  ON public.connected_accounts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = connected_accounts.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own connected accounts"
  ON public.connected_accounts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = connected_accounts.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own connected accounts"
  ON public.connected_accounts FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = connected_accounts.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- Account Tokens: Users can only access tokens for their connected accounts
CREATE POLICY "Users can view own account tokens"
  ON public.account_tokens FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.connected_accounts
      JOIN public.identities ON identities.id = connected_accounts.identity_id
      WHERE connected_accounts.id = account_tokens.connected_account_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own account tokens"
  ON public.account_tokens FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.connected_accounts
      JOIN public.identities ON identities.id = connected_accounts.identity_id
      WHERE connected_accounts.id = account_tokens.connected_account_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own account tokens"
  ON public.account_tokens FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.connected_accounts
      JOIN public.identities ON identities.id = connected_accounts.identity_id
      WHERE connected_accounts.id = account_tokens.connected_account_id
      AND identities.user_id = auth.uid()
    )
  );

-- Permissions Grants: Users can only access grants for their identities
CREATE POLICY "Users can view own permissions grants"
  ON public.permissions_grants FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = permissions_grants.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own permissions grants"
  ON public.permissions_grants FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = permissions_grants.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own permissions grants"
  ON public.permissions_grants FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = permissions_grants.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- Execution Proofs: Users can only access proofs for their identities
CREATE POLICY "Users can view own execution proofs"
  ON public.execution_proofs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = execution_proofs.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own execution proofs"
  ON public.execution_proofs FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = execution_proofs.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- Browser Sessions: Users can only access sessions for their identities
CREATE POLICY "Users can view own browser sessions"
  ON public.browser_sessions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_sessions.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own browser sessions"
  ON public.browser_sessions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_sessions.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own browser sessions"
  ON public.browser_sessions FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_sessions.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- Browser Tasks: Users can only access tasks for their identities
CREATE POLICY "Users can view own browser tasks"
  ON public.browser_tasks FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_tasks.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own browser tasks"
  ON public.browser_tasks FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_tasks.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own browser tasks"
  ON public.browser_tasks FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_tasks.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to get default identity for a user
CREATE OR REPLACE FUNCTION get_default_identity(user_uuid UUID)
RETURNS UUID AS $$
DECLARE
  default_id UUID;
BEGIN
  SELECT id INTO default_id
  FROM public.identities
  WHERE user_id = user_uuid
  AND is_default = true
  LIMIT 1;
  
  -- If no default, return first identity
  IF default_id IS NULL THEN
    SELECT id INTO default_id
    FROM public.identities
    WHERE user_id = user_uuid
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;
  
  RETURN default_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if permission is granted
CREATE OR REPLACE FUNCTION has_permission(
  identity_uuid UUID,
  provider_name TEXT,
  permission_name TEXT,
  scope_context JSONB DEFAULT '{}'::jsonb
)
RETURNS BOOLEAN AS $$
DECLARE
  grant_exists BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.permissions_grants
    WHERE identity_id = identity_uuid
    AND provider = provider_name
    AND permission = permission_name
    AND revoked_at IS NULL
    AND (expires_at IS NULL OR expires_at > NOW())
    AND (
      scope_json = scope_context
      OR scope_json @> scope_context
      OR scope_context = '{}'::jsonb
    )
  ) INTO grant_exists;
  
  RETURN grant_exists;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_identities_updated_at
  BEFORE UPDATE ON public.identities
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_connected_accounts_updated_at
  BEFORE UPDATE ON public.connected_accounts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_account_tokens_updated_at
  BEFORE UPDATE ON public.account_tokens
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_browser_sessions_updated_at
  BEFORE UPDATE ON public.browser_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_browser_tasks_updated_at
  BEFORE UPDATE ON public.browser_tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE public.identities IS 'User identities for multi-account management (Work, Personal, Client A, etc.)';
COMMENT ON TABLE public.connected_accounts IS 'Provider accounts (Gmail, Slack, etc.) linked to identities';
COMMENT ON TABLE public.account_tokens IS 'Encrypted OAuth tokens for connected accounts';
COMMENT ON TABLE public.permissions_grants IS 'Universal permission grants (READ, WRITE, SEND, SUBMIT, PAY, ADMIN)';
COMMENT ON TABLE public.execution_proofs IS 'Proof bundles for all external actions';
COMMENT ON TABLE public.browser_sessions IS 'Chrome extension authenticated sessions';
COMMENT ON TABLE public.browser_tasks IS 'Tasks sent to Chrome extension for execution';
