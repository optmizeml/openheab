/**
 * ECONOMIC CONTROL ENGINE
 * 
 * Continuously shape operational and financial state
 */

-- OrgStateSnapshot: Daily snapshots of organizational state
CREATE TABLE IF NOT EXISTS org_state_snapshots (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  subscription_spend DECIMAL(10, 2) NOT NULL DEFAULT 0,
  recurring_commitments INTEGER NOT NULL DEFAULT 0,
  vendor_count INTEGER NOT NULL DEFAULT 0,
  operational_load INTEGER NOT NULL DEFAULT 0, -- Number of active operation items
  predicted_load_7d INTEGER NOT NULL DEFAULT 0,
  predicted_spend_30d DECIMAL(10, 2) NOT NULL DEFAULT 0,
  risk_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (risk_score >= 0 AND risk_score <= 1),
  efficiency_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (efficiency_score >= 0 AND efficiency_score <= 1),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_state_snapshots_org_id ON org_state_snapshots(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_state_snapshots_timestamp ON org_state_snapshots(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_org_state_snapshots_org_timestamp ON org_state_snapshots(organization_id, timestamp DESC);

-- RLS Policies
ALTER TABLE org_state_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view state snapshots"
  ON org_state_snapshots FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_state_snapshots.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage state snapshots"
  ON org_state_snapshots FOR ALL
  USING (true);

-- TrajectoryForecast: Forecasts of future state
CREATE TABLE IF NOT EXISTS trajectory_forecasts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  horizon TEXT NOT NULL CHECK (horizon IN ('7d', '30d', '90d')),
  expected_spend DECIMAL(10, 2) NOT NULL DEFAULT 0,
  expected_incidents INTEGER NOT NULL DEFAULT 0,
  expected_manual_work INTEGER NOT NULL DEFAULT 0,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  forecasted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_until TIMESTAMPTZ NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trajectory_forecasts_org_id ON trajectory_forecasts(organization_id);
CREATE INDEX IF NOT EXISTS idx_trajectory_forecasts_horizon ON trajectory_forecasts(horizon);
CREATE INDEX IF NOT EXISTS idx_trajectory_forecasts_valid_until ON trajectory_forecasts(valid_until) WHERE valid_until > NOW();

-- RLS Policies
ALTER TABLE trajectory_forecasts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view trajectory forecasts"
  ON trajectory_forecasts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = trajectory_forecasts.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage trajectory forecasts"
  ON trajectory_forecasts FOR ALL
  USING (true);

-- ControlObjectives: System objectives for optimization
CREATE TABLE IF NOT EXISTS control_objectives (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  objective_type TEXT NOT NULL CHECK (objective_type IN ('minimize', 'maximize')),
  metric_name TEXT NOT NULL CHECK (metric_name IN (
    'unexpected_spend',
    'unresolved_operations',
    'manual_workload',
    'guarantee_stability',
    'prevention_rate',
    'predictability'
  )),
  target_value DECIMAL(10, 2),
  current_value DECIMAL(10, 2),
  priority INTEGER NOT NULL DEFAULT 5 CHECK (priority >= 1 AND priority <= 10),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, metric_name)
);

CREATE INDEX IF NOT EXISTS idx_control_objectives_org_id ON control_objectives(organization_id);
CREATE INDEX IF NOT EXISTS idx_control_objectives_enabled ON control_objectives(enabled) WHERE enabled = true;

-- RLS Policies
ALTER TABLE control_objectives ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view control objectives"
  ON control_objectives FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = control_objectives.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage control objectives"
  ON control_objectives FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = control_objectives.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- AdjustmentPlans: Plans to adjust organizational state
CREATE TABLE IF NOT EXISTS adjustment_plans (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  target_metric TEXT NOT NULL,
  reason TEXT NOT NULL,
  expected_impact DECIMAL(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executing', 'completed', 'cancelled')),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  actual_impact DECIMAL(10, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_adjustment_plans_org_id ON adjustment_plans(organization_id);
CREATE INDEX IF NOT EXISTS idx_adjustment_plans_status ON adjustment_plans(status) WHERE status IN ('pending', 'executing');

-- RLS Policies
ALTER TABLE adjustment_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view adjustment plans"
  ON adjustment_plans FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = adjustment_plans.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage adjustment plans"
  ON adjustment_plans FOR ALL
  USING (true);

-- AdjustmentActions: Individual actions within a plan
CREATE TABLE IF NOT EXISTS adjustment_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  adjustment_plan_id TEXT NOT NULL REFERENCES adjustment_plans(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (action_type IN (
    'downgrade_service',
    'consolidate_vendor',
    'pre_negotiate_renewal',
    'change_payment_timing',
    'request_invoice_batching',
    'enforce_policy_auto',
    'cancel_unused',
    'optimize_subscription'
  )),
  action_description TEXT NOT NULL,
  target_vendor TEXT,
  target_domain TEXT,
  expected_savings DECIMAL(10, 2),
  execution_run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executing', 'completed', 'failed', 'skipped')),
  executed_at TIMESTAMPTZ,
  actual_savings DECIMAL(10, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_adjustment_actions_plan_id ON adjustment_actions(adjustment_plan_id);
CREATE INDEX IF NOT EXISTS idx_adjustment_actions_status ON adjustment_actions(status) WHERE status IN ('pending', 'executing');

-- RLS Policies
ALTER TABLE adjustment_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view adjustment actions"
  ON adjustment_actions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM adjustment_plans
      WHERE adjustment_plans.id = adjustment_actions.adjustment_plan_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = adjustment_plans.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage adjustment actions"
  ON adjustment_actions FOR ALL
  USING (true);

-- ForecastAccuracy: Track forecast vs actual
CREATE TABLE IF NOT EXISTS forecast_accuracy (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  forecast_id TEXT NOT NULL REFERENCES trajectory_forecasts(id) ON DELETE CASCADE,
  metric_name TEXT NOT NULL,
  forecasted_value DECIMAL(10, 2) NOT NULL,
  actual_value DECIMAL(10, 2) NOT NULL,
  divergence_percentage DECIMAL(5, 2) NOT NULL,
  measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_forecast_id ON forecast_accuracy(forecast_id);
CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_divergence ON forecast_accuracy(divergence_percentage DESC);

-- RLS Policies
ALTER TABLE forecast_accuracy ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view forecast accuracy"
  ON forecast_accuracy FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM trajectory_forecasts
      WHERE trajectory_forecasts.id = forecast_accuracy.forecast_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = trajectory_forecasts.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage forecast accuracy"
  ON forecast_accuracy FOR ALL
  USING (true);

-- Add economic_authority to user_policies
ALTER TABLE user_policies ADD COLUMN IF NOT EXISTS economic_authority TEXT CHECK (economic_authority IN ('observe_only', 'recommend', 'gradual_auto', 'full_control'));

-- Triggers
CREATE OR REPLACE FUNCTION update_adjustment_plans_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_adjustment_plans_updated_at
  BEFORE UPDATE ON adjustment_plans
  FOR EACH ROW
  EXECUTE FUNCTION update_adjustment_plans_updated_at();

CREATE TRIGGER update_adjustment_actions_updated_at
  BEFORE UPDATE ON adjustment_actions
  FOR EACH ROW
  EXECUTE FUNCTION update_adjustment_plans_updated_at();

CREATE TRIGGER update_control_objectives_updated_at
  BEFORE UPDATE ON control_objectives
  FOR EACH ROW
  EXECUTE FUNCTION update_adjustment_plans_updated_at();
