-- Org execution budgets (cost controls)

CREATE TABLE IF NOT EXISTS org_execution_budgets (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  max_actions_per_hour INTEGER NOT NULL DEFAULT 30,
  max_actions_per_day INTEGER NOT NULL DEFAULT 500,
  max_failures_per_hour INTEGER NOT NULL DEFAULT 100,
  max_sidecar_runs_per_hour INTEGER NOT NULL DEFAULT 50,
  max_runtime_runs_per_hour INTEGER NOT NULL DEFAULT 20,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_execution_budgets_org
ON org_execution_budgets(organization_id);

COMMENT ON TABLE org_execution_budgets IS 'Per-org execution budgets and quotas';
COMMENT ON COLUMN org_execution_budgets.max_actions_per_hour IS 'Max connector actions per hour';
COMMENT ON COLUMN org_execution_budgets.max_actions_per_day IS 'Max connector actions per day';
COMMENT ON COLUMN org_execution_budgets.max_failures_per_hour IS 'Max failures per hour before throttling';
COMMENT ON COLUMN org_execution_budgets.max_sidecar_runs_per_hour IS 'Max sidecar execution runs per hour';
COMMENT ON COLUMN org_execution_budgets.max_runtime_runs_per_hour IS 'Max runtime node runs per hour';

ALTER TABLE org_execution_budgets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_execution_budgets" ON org_execution_budgets;
CREATE POLICY "Service role org_execution_budgets" ON org_execution_budgets
  FOR ALL TO service_role USING (true) WITH CHECK (true);
