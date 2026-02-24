-- ExecutionOS v2.2 — Usage limits and enterprise feature flags.

CREATE TABLE IF NOT EXISTS organization_usage (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  subjects_cleared INT NOT NULL DEFAULT 0,
  weighted_volume NUMERIC NOT NULL DEFAULT 0,
  drift_events INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, month)
);

CREATE INDEX IF NOT EXISTS idx_organization_usage_month ON organization_usage(month DESC);

COMMENT ON TABLE organization_usage IS 'v2.2: Monthly usage. Free tier: 500 subjects/month, 30-day history.';

CREATE TABLE IF NOT EXISTS organization_features (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  audit_export BOOLEAN NOT NULL DEFAULT FALSE,
  economic_weight BOOLEAN NOT NULL DEFAULT FALSE,
  drift_alerts BOOLEAN NOT NULL DEFAULT FALSE,
  extended_history BOOLEAN NOT NULL DEFAULT FALSE,
  sla_priority BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE organization_features IS 'v2.2: Enterprise features. Gated by paid tier.';

ALTER TABLE organization_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_organization_usage" ON organization_usage
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE organization_features ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_organization_features" ON organization_features
  FOR ALL TO service_role USING (true) WITH CHECK (true);
