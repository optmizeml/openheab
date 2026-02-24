-- Execution Error Budget System (SLO Discipline)
-- v1.10.1 Controlled Rollout Mode

CREATE TABLE IF NOT EXISTS execution_error_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  total_executions INTEGER NOT NULL DEFAULT 0,
  failed_executions INTEGER NOT NULL DEFAULT 0,
  error_budget_remaining FLOAT NOT NULL DEFAULT 1.0,
  slo_target FLOAT NOT NULL DEFAULT 0.995, -- 99.5% success rate
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, period_start)
);

CREATE INDEX IF NOT EXISTS idx_execution_error_budgets_org_period ON execution_error_budgets(organization_id, period_start DESC);
CREATE INDEX IF NOT EXISTS idx_execution_error_budgets_period_end ON execution_error_budgets(period_end);

-- RLS Policies
ALTER TABLE execution_error_budgets ENABLE ROW LEVEL SECURITY;

-- Service role has full access
CREATE POLICY "service_role_full_access_error_budgets" ON execution_error_budgets
  FOR ALL USING (auth.role() = 'service_role');

-- Org members can read their org's budgets
CREATE POLICY "org_members_read_error_budgets" ON execution_error_budgets
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );
