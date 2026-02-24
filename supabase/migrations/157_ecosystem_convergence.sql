-- ECOSYSTEM CONVERGENCE LAYER (ECL)
-- Forces ecosystem convergence through measurable operational economics.

-- ========== ENROLLMENT PACKS ==========
CREATE TABLE IF NOT EXISTS enrollment_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  counterparty_org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  payload_json JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE(organization_id, counterparty_org_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollment_packs_org ON enrollment_packs(organization_id);
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_counterparty ON enrollment_packs(counterparty_org_id);
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_created ON enrollment_packs(created_at DESC);

-- ========== CONVERGENCE POLICY HISTORY ==========
CREATE TABLE IF NOT EXISTS convergence_policy_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  old_policy JSONB,
  new_policy JSONB NOT NULL,
  reason_codes TEXT[] NOT NULL,
  metrics_digest JSONB,
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_convergence_policy_org ON convergence_policy_history(organization_id);
CREATE INDEX IF NOT EXISTS idx_convergence_policy_system ON convergence_policy_history(external_system);
CREATE INDEX IF NOT EXISTS idx_convergence_policy_effective ON convergence_policy_history(effective_at DESC);

-- Add new violation types for ECL
-- Update operational_violations violation_type constraint to include ECL types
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
    'counterfactual_execution',
    'noncompliant_native_required', -- ECL SECTION 6
    'adversarial_drift' -- ECL SECTION 8
  ));

-- RLS
ALTER TABLE enrollment_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE convergence_policy_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org enrollment_packs" ON enrollment_packs FOR SELECT USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org convergence_policy_history" ON convergence_policy_history FOR SELECT USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
