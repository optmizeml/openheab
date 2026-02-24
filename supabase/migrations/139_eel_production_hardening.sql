-- EEL PRODUCTION HARDENING
-- organization_id on transaction_intents; remediation strategy adapter mapping; delivery queue lock.

-- ========== SECTION 1: transaction_intents.organization_id ==========
ALTER TABLE transaction_intents
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_transaction_intents_org_created
  ON transaction_intents(organization_id, created_at);

-- ========== SECTION 2: remediation_strategies adapter mapping ==========
ALTER TABLE remediation_strategies
  ADD COLUMN IF NOT EXISTS system_name TEXT,
  ADD COLUMN IF NOT EXISTS adapter_action TEXT,
  ADD COLUMN IF NOT EXISTS min_confidence NUMERIC DEFAULT 0.7 CHECK (min_confidence >= 0 AND min_confidence <= 1),
  ADD COLUMN IF NOT EXISTS requires_dispute_override BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN remediation_strategies.reversal_action IS 'Deprecated: use adapter_action + system_name';
COMMENT ON COLUMN remediation_strategies.adapter_action IS 'Canonical action key e.g. jira.close_ticket_confirmed, xero.request_refund';

-- ========== SECTION 3: deliveries status 'running' for lock ==========
ALTER TABLE deliveries DROP CONSTRAINT IF EXISTS deliveries_status_check;
ALTER TABLE deliveries ADD CONSTRAINT deliveries_status_check
  CHECK (status IN ('pending', 'running', 'sent', 'failed'));
