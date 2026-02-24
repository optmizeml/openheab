-- ASSUMPTION ENGINE — Network Default Behavior Layer
-- Makes it irrational for external systems to implement their own workflows.
-- ExecutionOS transitions from verifier to executor.

-- ========== SECTION 1: ASSUMABLE OUTCOMES ==========
-- assumed_state is computed from settlement finality (irreversible = true)

-- ========== SECTION 2: SKIP EXECUTION CONTRACT ==========
-- X-ExecutionOS-Skip-Execution header (computed in application layer)

-- ========== SECTION 3: NEGATIVE WORK DETECTION ==========
-- Add redundant_execution to operational_violations violation_type
ALTER TABLE operational_violations DROP CONSTRAINT IF EXISTS operational_violations_violation_type_check;
ALTER TABLE operational_violations ADD CONSTRAINT operational_violations_violation_type_check
  CHECK (violation_type IN (
    'invalid_finality_transition',
    'contradiction_ignored',
    'manual_action_after_deny',
    'bypass_executionos',
    'finality_downgrade_attempt',
    'duplicate_execution',
    'idempotency_violation',
    'redundant_execution'
  ));

-- ========== SECTION 4: DEFAULT HANDOFF MODE ==========
-- Add 'native' to delegated_workflows execution_mode
ALTER TABLE delegated_workflows DROP CONSTRAINT IF EXISTS delegated_workflows_execution_mode_check;
ALTER TABLE delegated_workflows ADD CONSTRAINT delegated_workflows_execution_mode_check
  CHECK (execution_mode IN ('assist', 'execute', 'enforce', 'native'));

-- Track metrics for native mode upgrade
CREATE TABLE IF NOT EXISTS workflow_assumption_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  irreversible_settlements_7d INTEGER NOT NULL DEFAULT 0,
  contradiction_rate_7d DECIMAL(5, 4) NOT NULL DEFAULT 0,
  redundant_executions_7d INTEGER NOT NULL DEFAULT 0,
  fast_path_usage_7d INTEGER NOT NULL DEFAULT 0,
  should_upgrade_to_native BOOLEAN NOT NULL DEFAULT false,
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_workflow_assumption_metrics_org ON workflow_assumption_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_workflow_assumption_metrics_system ON workflow_assumption_metrics(external_system, workflow_name);
CREATE INDEX IF NOT EXISTS idx_workflow_assumption_metrics_upgrade ON workflow_assumption_metrics(should_upgrade_to_native) WHERE should_upgrade_to_native = true;

ALTER TABLE workflow_assumption_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org workflow_assumption_metrics" ON workflow_assumption_metrics FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 5: ADAPTIVE AUTHORITY ==========
-- Add authority_stage to workflow_compliance_status
ALTER TABLE workflow_compliance_status
  ADD COLUMN IF NOT EXISTS authority_stage TEXT DEFAULT 'advisory' CHECK (authority_stage IN ('advisory', 'blocking', 'native'));

CREATE INDEX IF NOT EXISTS idx_workflow_compliance_authority_stage ON workflow_compliance_status(authority_stage);

-- ========== SECTION 6: PREDICTIVE ASSUMPTION ==========
CREATE TABLE IF NOT EXISTS predictive_assumptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  predicted_state TEXT NOT NULL,
  future_assumed_state BOOLEAN NOT NULL DEFAULT false,
  effective_at TIMESTAMPTZ NOT NULL,
  confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  basis_type TEXT NOT NULL CHECK (basis_type IN ('scheduled', 'guaranteed', 'confirmed', 'irreversible_settlement')),
  basis_reference_id TEXT, -- e.g. settlement_id, scheduled_event_id
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE(organization_id, subject_type, subject_fingerprint, predicted_state)
);

CREATE INDEX IF NOT EXISTS idx_predictive_assumptions_org ON predictive_assumptions(organization_id);
CREATE INDEX IF NOT EXISTS idx_predictive_assumptions_subject ON predictive_assumptions(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_predictive_assumptions_effective ON predictive_assumptions(effective_at) WHERE future_assumed_state = true;

ALTER TABLE predictive_assumptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org predictive_assumptions" ON predictive_assumptions FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 7: INTEGRATION SIMPLIFICATION SIGNAL ==========
-- Add code_eliminated_estimate to protocol_metrics
-- (metric_name already supports custom names, no schema change needed)

-- Track workflow complexity reduction
CREATE TABLE IF NOT EXISTS workflow_complexity_tracking (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  original_complexity_score INTEGER, -- Lines of logic / complexity metric
  current_complexity_score INTEGER,
  code_eliminated_estimate INTEGER NOT NULL DEFAULT 0,
  logic_replaced_by_executionos TEXT[], -- List of logic types replaced
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_workflow_complexity_org ON workflow_complexity_tracking(organization_id);
CREATE INDEX IF NOT EXISTS idx_workflow_complexity_system ON workflow_complexity_tracking(external_system, workflow_name);

ALTER TABLE workflow_complexity_tracking ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org workflow_complexity_tracking" ON workflow_complexity_tracking FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 8: HARD GUARANTEE ==========
-- Track assumption liability bindings
CREATE TABLE IF NOT EXISTS assumption_liability_bindings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  settlement_id TEXT REFERENCES settlement_records(id) ON DELETE CASCADE,
  authoritative_state_id TEXT REFERENCES authoritative_states(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  assumed_state BOOLEAN NOT NULL DEFAULT false,
  liability_coverage_id TEXT, -- Reference to coverage that backs this assumption
  remediation_required BOOLEAN NOT NULL DEFAULT false,
  remediation_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(settlement_id, authoritative_state_id)
);

CREATE INDEX IF NOT EXISTS idx_assumption_liability_settlement ON assumption_liability_bindings(settlement_id);
CREATE INDEX IF NOT EXISTS idx_assumption_liability_state ON assumption_liability_bindings(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_assumption_liability_org ON assumption_liability_bindings(organization_id);
CREATE INDEX IF NOT EXISTS idx_assumption_liability_remediation ON assumption_liability_bindings(remediation_required) WHERE remediation_required = true;

ALTER TABLE assumption_liability_bindings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org assumption_liability_bindings" ON assumption_liability_bindings FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Trigger to update updated_at
CREATE TRIGGER update_workflow_assumption_metrics_updated_at
  BEFORE UPDATE ON workflow_assumption_metrics
  FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_workflow_complexity_tracking_updated_at
  BEFORE UPDATE ON workflow_complexity_tracking
  FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
