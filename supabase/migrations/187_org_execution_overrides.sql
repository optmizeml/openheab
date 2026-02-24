-- Org execution overrides (kill switches for incidents)

CREATE TABLE IF NOT EXISTS org_execution_overrides (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  execution_disabled BOOLEAN NOT NULL DEFAULT false,
  reason_code TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by_user_id UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_org_execution_overrides_disabled
ON org_execution_overrides(execution_disabled, updated_at DESC);

COMMENT ON TABLE org_execution_overrides IS 'Per-org execution kill switches for incidents';
COMMENT ON COLUMN org_execution_overrides.execution_disabled IS 'When true, blocks all execution for this org';
COMMENT ON COLUMN org_execution_overrides.reason_code IS 'Short reason code (e.g., INCIDENT, MAINTENANCE)';

ALTER TABLE org_execution_overrides ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_execution_overrides" ON org_execution_overrides;
CREATE POLICY "Service role org_execution_overrides" ON org_execution_overrides
  FOR ALL TO service_role USING (true) WITH CHECK (true);
