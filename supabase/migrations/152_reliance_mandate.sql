-- RELIANCE MANDATE LAYER
-- External systems shift from verifying ExecutionOS events to being required to rely on them.
-- The system makes re-verification riskier than acceptance.

-- ========== SECTION 1: RELIANCE DECLARATION ==========
ALTER TABLE execution_events
  ADD COLUMN IF NOT EXISTS reliance_level TEXT NOT NULL DEFAULT 'advisory' CHECK (reliance_level IN ('advisory', 'safe_to_rely', 'must_rely')),
  ADD COLUMN IF NOT EXISTS reliance_window_expires_at TIMESTAMPTZ; -- SECTION 4: Safe acceptance window

CREATE INDEX IF NOT EXISTS idx_execution_events_reliance_level ON execution_events(reliance_level);
CREATE INDEX IF NOT EXISTS idx_execution_events_reliance_window ON execution_events(reliance_window_expires_at) WHERE reliance_window_expires_at IS NOT NULL;

-- ========== SECTION 3: DUPLICATE ACTION DETECTION ==========
-- Add counterfactual_execution to operational_violations violation_type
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
    'redundant_execution',
    'counterfactual_execution'
  ));

-- Track reliance violations for escalation
CREATE TABLE IF NOT EXISTS reliance_violations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  execution_event_id TEXT NOT NULL REFERENCES execution_events(execution_event_id) ON DELETE CASCADE,
  violation_type TEXT NOT NULL CHECK (violation_type IN ('counterfactual_execution', 'reliance_window_expired', 'must_rely_ignored')),
  action_performed TEXT NOT NULL, -- What action was performed despite must_rely
  reliance_level TEXT NOT NULL CHECK (reliance_level IN ('advisory', 'safe_to_rely', 'must_rely')),
  violation_count INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, execution_event_id, violation_type)
);

CREATE INDEX IF NOT EXISTS idx_reliance_violations_org ON reliance_violations(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_violations_system ON reliance_violations(external_system, workflow_name);
CREATE INDEX IF NOT EXISTS idx_reliance_violations_event ON reliance_violations(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_reliance_violations_type ON reliance_violations(violation_type);

ALTER TABLE reliance_violations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org reliance_violations" ON reliance_violations FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 5: AUTOMATIC RELIANCE ESCALATION ==========
-- Add native_required to delegated_workflows execution_mode
ALTER TABLE delegated_workflows DROP CONSTRAINT IF EXISTS delegated_workflows_execution_mode_check;
ALTER TABLE delegated_workflows ADD CONSTRAINT delegated_workflows_execution_mode_check
  CHECK (execution_mode IN ('assist', 'execute', 'enforce', 'native', 'native_required'));

-- Track reliance compliance for escalation decisions
CREATE TABLE IF NOT EXISTS reliance_compliance (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  must_rely_events_count INTEGER NOT NULL DEFAULT 0,
  counterfactual_executions_count INTEGER NOT NULL DEFAULT 0,
  reliance_compliance_rate DECIMAL(5, 4) NOT NULL DEFAULT 1.0 CHECK (reliance_compliance_rate >= 0 AND reliance_compliance_rate <= 1),
  should_escalate_to_native_required BOOLEAN NOT NULL DEFAULT false,
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_reliance_compliance_org ON reliance_compliance(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_compliance_system ON reliance_compliance(external_system, workflow_name);
CREATE INDEX IF NOT EXISTS idx_reliance_compliance_escalate ON reliance_compliance(should_escalate_to_native_required) WHERE should_escalate_to_native_required = true;

ALTER TABLE reliance_compliance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org reliance_compliance" ON reliance_compliance FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

CREATE TRIGGER update_reliance_compliance_updated_at
  BEFORE UPDATE ON reliance_compliance
  FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
