-- Connector Marketplace Tables

-- API Key Connections
CREATE TABLE IF NOT EXISTS api_key_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'hubspot', 'pipedrive', 'salesforce', 'jira', 'asana'
  api_key TEXT NOT NULL, -- Encrypted in production
  base_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, provider)
);

-- Connector Proofs (for all connector types)
CREATE TABLE IF NOT EXISTS connector_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_id TEXT NOT NULL,
  action_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload JSONB NOT NULL,
  result JSONB,
  external_id TEXT,
  external_link TEXT,
  screenshot TEXT, -- Base64 encoded
  error TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(action_id)
);

-- Connector Status (tracking)
CREATE TABLE IF NOT EXISTS connector_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('connected', 'disconnected', 'error', 'expired')),
  last_check TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, connector_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_api_key_connections_user ON api_key_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_connector_proofs_user ON connector_proofs(user_id);
CREATE INDEX IF NOT EXISTS idx_connector_proofs_action ON connector_proofs(action_id);
CREATE INDEX IF NOT EXISTS idx_connector_status_user ON connector_status(user_id);

-- RLS Policies
ALTER TABLE api_key_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own API key connections"
  ON api_key_connections FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view own connector proofs"
  ON connector_proofs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view own connector status"
  ON connector_status FOR SELECT
  USING (auth.uid()::text = user_id);
