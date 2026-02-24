-- Phase 33: OperationalIntent — declared desired outcome (not a workflow)

CREATE TABLE IF NOT EXISTS operational_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  desired_state TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'fulfilled', 'blocked', 'expired')),
  fulfillment_execution_event_id TEXT NULL,
  blocking_execution_event_id TEXT NULL,
  created_via TEXT NOT NULL
    CHECK (created_via IN ('api', 'sidecar', 'connector', 'runtime')),
  counterparty_fingerprint TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operational_intents_org ON operational_intents(organization_id);
CREATE INDEX IF NOT EXISTS idx_operational_intents_status ON operational_intents(status) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_operational_intents_subject ON operational_intents(organization_id, subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_operational_intents_fulfillment ON operational_intents(fulfillment_execution_event_id) WHERE fulfillment_execution_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_operational_intents_counterparty ON operational_intents(organization_id, counterparty_fingerprint) WHERE counterparty_fingerprint IS NOT NULL;

ALTER TABLE operational_intents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role operational_intents" ON operational_intents;
CREATE POLICY "Service role operational_intents" ON operational_intents FOR ALL TO service_role USING (true) WITH CHECK (true);
