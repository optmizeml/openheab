-- PHASE 6: Connector Framework & Reliability
-- Tables for connector health monitoring, token management, multi-account support, and capability contracts

-- Connector health checks
CREATE TABLE IF NOT EXISTS connector_health_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connector_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  healthy BOOLEAN NOT NULL,
  status TEXT NOT NULL, -- 'connected', 'disconnected', 'error', 'expired'
  error TEXT,
  error_code TEXT, -- ConnectorErrorCode enum
  auto_repaired BOOLEAN NOT NULL DEFAULT false,
  repair_action TEXT,
  response_time_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_status CHECK (status IN ('connected', 'disconnected', 'error', 'expired'))
);

CREATE INDEX idx_connector_health_connector ON connector_health_checks(connector_id);
CREATE INDEX idx_connector_health_user ON connector_health_checks(user_id);
CREATE INDEX idx_connector_health_healthy ON connector_health_checks(healthy);
CREATE INDEX idx_connector_health_created ON connector_health_checks(created_at);

-- Connector accounts (multi-account support)
CREATE TABLE IF NOT EXISTS connector_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_id TEXT NOT NULL,
  account_name TEXT NOT NULL,
  account_email TEXT,
  account_id TEXT, -- External account ID
  is_default BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'connected', -- 'connected', 'disconnected', 'error', 'expired'
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_status CHECK (status IN ('connected', 'disconnected', 'error', 'expired'))
);

CREATE INDEX idx_connector_accounts_user ON connector_accounts(user_id);
CREATE INDEX idx_connector_accounts_connector ON connector_accounts(connector_id);
CREATE INDEX idx_connector_accounts_default ON connector_accounts(is_default);
CREATE INDEX idx_connector_accounts_status ON connector_accounts(status);

-- Capability contracts (dry-run previews)
CREATE TABLE IF NOT EXISTS capability_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  capability_id TEXT NOT NULL,
  connector_id TEXT NOT NULL,
  action TEXT NOT NULL,
  input_schema JSONB NOT NULL,
  output_schema JSONB NOT NULL,
  risk_level TEXT NOT NULL, -- 'low', 'medium', 'high'
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  rate_limit JSONB, -- { requestsPerMinute, requestsPerHour, requestsPerDay }
  idempotent BOOLEAN NOT NULL DEFAULT false,
  reversible BOOLEAN NOT NULL DEFAULT false,
  estimated_duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_risk_level CHECK (risk_level IN ('low', 'medium', 'high'))
);

CREATE INDEX idx_capability_contracts_capability ON capability_contracts(capability_id);
CREATE INDEX idx_capability_contracts_connector ON capability_contracts(connector_id);
CREATE INDEX idx_capability_contracts_action ON capability_contracts(action);

-- Dry-run previews
CREATE TABLE IF NOT EXISTS dry_run_previews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  capability_id TEXT NOT NULL,
  connector_id TEXT NOT NULL,
  input JSONB NOT NULL,
  preview JSONB NOT NULL, -- Full preview object
  proof_preview JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_dry_run_previews_user ON dry_run_previews(user_id);
CREATE INDEX idx_dry_run_previews_capability ON dry_run_previews(capability_id);
CREATE INDEX idx_dry_run_previews_connector ON dry_run_previews(connector_id);
CREATE INDEX idx_dry_run_previews_created ON dry_run_previews(created_at);

-- RLS Policies
ALTER TABLE connector_health_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE capability_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE dry_run_previews ENABLE ROW LEVEL SECURITY;

-- Users can only access their own health checks
CREATE POLICY "Users can view their own health checks"
  ON connector_health_checks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert health checks"
  ON connector_health_checks FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own accounts
CREATE POLICY "Users can view their own accounts"
  ON connector_accounts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own accounts"
  ON connector_accounts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own accounts"
  ON connector_accounts FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own accounts"
  ON connector_accounts FOR DELETE
  USING (auth.uid() = user_id);

-- Capability contracts are public (read-only for users)
CREATE POLICY "Users can view capability contracts"
  ON capability_contracts FOR SELECT
  USING (true);

CREATE POLICY "System can manage capability contracts"
  ON capability_contracts FOR ALL
  USING (true); -- System manages contracts

-- Users can only access their own dry-run previews
CREATE POLICY "Users can view their own dry-run previews"
  ON dry_run_previews FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own dry-run previews"
  ON dry_run_previews FOR INSERT
  WITH CHECK (auth.uid() = user_id);
