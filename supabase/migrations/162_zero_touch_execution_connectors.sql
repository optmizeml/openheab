-- ZERO-TOUCH EXECUTION CONNECTORS
-- Organization-scoped connectors for automatic execution after one-time connection (OAuth/API key)
-- No credential stuffing, no bypassing MFA/CAPTCHA, only official APIs and user-consented sessions

-- ========== SECTION 1: ORGANIZATION CONNECTIONS ==========
CREATE TABLE IF NOT EXISTS org_connections (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  system_name TEXT NOT NULL CHECK (system_name IN ('jira', 'zendesk', 'slack', 'xero', 'okta', 'google', 'microsoft', 'stripe', 'custom')),
  auth_type TEXT NOT NULL CHECK (auth_type IN ('oauth', 'api_key', 'webhook_only')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'needs_reauth', 'error')),
  scopes_json JSONB DEFAULT '[]'::JSONB,
  metadata JSONB DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  UNIQUE(organization_id, system_name)
);

CREATE INDEX IF NOT EXISTS idx_org_connections_org ON org_connections(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_connections_system ON org_connections(system_name);
CREATE INDEX IF NOT EXISTS idx_org_connections_status ON org_connections(status) WHERE status = 'active';

-- RLS: Service role only (re-runnable)
ALTER TABLE org_connections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only org_connections" ON org_connections;
CREATE POLICY "Service role only org_connections"
  ON org_connections FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== SECTION 2: CONNECTION SECRETS (ENCRYPTED) ==========
CREATE TABLE IF NOT EXISTS connection_secrets (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  encrypted_blob BYTEA NOT NULL, -- AES-256-GCM encrypted: ciphertext + nonce + tag
  key_version INTEGER NOT NULL DEFAULT 1,
  associated_data_hash TEXT NOT NULL, -- Hash of orgId + systemName + connectionId for AEAD binding
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connection_secrets_connection ON connection_secrets(connection_id);
CREATE INDEX IF NOT EXISTS idx_connection_secrets_key_version ON connection_secrets(key_version);

-- RLS: Service role only (re-runnable)
ALTER TABLE connection_secrets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connection_secrets" ON connection_secrets;
CREATE POLICY "Service role only connection_secrets"
  ON connection_secrets FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== SECTION 3: CONNECTOR EVENTS (AUDIT LOG) ==========
CREATE TABLE IF NOT EXISTS connector_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('connected', 'disconnected', 'reauth_required', 'action_executed', 'action_failed', 'token_refreshed', 'error')),
  detail_json JSONB DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connector_events_connection ON connector_events(connection_id);
CREATE INDEX IF NOT EXISTS idx_connector_events_type ON connector_events(event_type);
CREATE INDEX IF NOT EXISTS idx_connector_events_created ON connector_events(created_at DESC);

-- RLS: Service role only (re-runnable)
ALTER TABLE connector_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_events" ON connector_events;
CREATE POLICY "Service role only connector_events"
  ON connector_events FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== SECTION 4: CONNECTOR ACTION RECORDS (IDEMPOTENCY) ==========
-- Zero-touch connectors only. CAL/migration 137 owns adapter_action_records; do not touch it.
CREATE TABLE IF NOT EXISTS connector_action_records (
  id BIGSERIAL PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  execution_event_id TEXT NULL,
  receipt_hash TEXT NULL,
  action_key TEXT NOT NULL,
  external_record_id TEXT NULL,
  outcome TEXT NOT NULL DEFAULT 'completed' CHECK (outcome IN ('completed', 'skipped_idempotent', 'failed')),
  detail_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (connection_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_connector_action_records_connection_created ON connector_action_records(connection_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_connector_action_records_idempotency ON connector_action_records(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_connector_action_records_execution_event ON connector_action_records(execution_event_id) WHERE execution_event_id IS NOT NULL;

-- RLS: Service role only (re-runnable: drop then create)
ALTER TABLE connector_action_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_action_records" ON connector_action_records;
CREATE POLICY "Service role only connector_action_records"
  ON connector_action_records FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ========== SECTION 5: OAUTH STATE STORAGE ==========
CREATE TABLE IF NOT EXISTS connector_oauth_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  state_token TEXT NOT NULL UNIQUE,
  organization_id UUID NOT NULL,
  system_name TEXT NOT NULL,
  user_id UUID NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connector_oauth_states_token ON connector_oauth_states(state_token);
CREATE INDEX IF NOT EXISTS idx_connector_oauth_states_expires ON connector_oauth_states(expires_at);

-- Cleanup expired states (via cron or manual)
CREATE INDEX IF NOT EXISTS idx_connector_oauth_states_cleanup ON connector_oauth_states(expires_at) WHERE expires_at < NOW();

-- RLS: Service role only (re-runnable)
ALTER TABLE connector_oauth_states ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_oauth_states" ON connector_oauth_states;
CREATE POLICY "Service role only connector_oauth_states"
  ON connector_oauth_states FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== SECTION 6: RATE LIMITING ==========
CREATE TABLE IF NOT EXISTS connector_rate_limits (
  connection_id TEXT PRIMARY KEY REFERENCES org_connections(id) ON DELETE CASCADE,
  tokens REAL NOT NULL DEFAULT 0,
  last_refill TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connector_rate_limits_refill ON connector_rate_limits(last_refill);

-- RLS: Service role only (re-runnable)
ALTER TABLE connector_rate_limits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_rate_limits" ON connector_rate_limits;
CREATE POLICY "Service role only connector_rate_limits"
  ON connector_rate_limits FOR ALL TO service_role USING (true) WITH CHECK (true);
