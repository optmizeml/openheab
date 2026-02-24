-- ExecutionOS v2.2 — Activation funnel instrumentation. No PII.

CREATE TABLE IF NOT EXISTS activation_metrics (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  stripe_webhook_connected BOOLEAN NOT NULL DEFAULT FALSE,
  provisioning_adapter_connected BOOLEAN NOT NULL DEFAULT FALSE,
  first_canonical_event_at TIMESTAMPTZ NULL,
  first_drift_detected_at TIMESTAMPTZ NULL,
  first_policy_proceed_at TIMESTAMPTZ NULL,
  subjects_cleared_count INT NOT NULL DEFAULT 0,
  last_active_at TIMESTAMPTZ NULL,
  organization_deleted_reconciliation_jobs BOOLEAN NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activation_metrics_last_active ON activation_metrics(last_active_at DESC);

COMMENT ON TABLE activation_metrics IS 'v2.2: Activation funnel. No PII.';
COMMENT ON COLUMN activation_metrics.organization_deleted_reconciliation_jobs IS 'Self-reported: org removed reconciliation job. Internal product validation only.';

ALTER TABLE activation_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_activation_metrics" ON activation_metrics
  FOR ALL TO service_role USING (true) WITH CHECK (true);
