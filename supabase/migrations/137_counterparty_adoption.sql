-- COUNTERPARTY ADOPTION LAYER (CAL)
-- Delivery reliability, action adapters, idempotency.

-- ========== SECTION 4: DELIVERY QUEUE ==========
CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  destination_type TEXT NOT NULL CHECK (destination_type IN ('webhook', 'elil_subscription', 'btn_broadcast')),
  destination_url TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TIMESTAMPTZ,
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_deliveries_idempotency ON deliveries(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status);
CREATE INDEX IF NOT EXISTS idx_deliveries_next_retry ON deliveries(next_retry_at) WHERE status = 'pending';

-- ========== SECTION 3: ACTION ADAPTERS ==========
CREATE TABLE IF NOT EXISTS counterparty_action_adapters (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disabled' CHECK (status IN ('enabled', 'disabled')),
  config_ref TEXT,
  allowed_actions JSONB NOT NULL DEFAULT '[]',
  min_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.85 CHECK (min_confidence >= 0 AND min_confidence <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, system_name)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_action_adapters_org ON counterparty_action_adapters(organization_id);

CREATE TABLE IF NOT EXISTS adapter_action_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  adapter_id TEXT NOT NULL REFERENCES counterparty_action_adapters(id) ON DELETE CASCADE,
  authoritative_state_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('executed', 'skipped_idempotent', 'skipped_policy', 'error')),
  external_id TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_adapter_action_records_adapter ON adapter_action_records(adapter_id);

-- RLS
ALTER TABLE deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE counterparty_action_adapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE adapter_action_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org deliveries" ON deliveries FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org counterparty_action_adapters" ON counterparty_action_adapters FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Adapter adapter_action_records" ON adapter_action_records FOR ALL USING (
  adapter_id IN (SELECT id FROM counterparty_action_adapters)
);

CREATE TRIGGER update_deliveries_updated_at
  BEFORE UPDATE ON deliveries FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_counterparty_action_adapters_updated_at
  BEFORE UPDATE ON counterparty_action_adapters FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
