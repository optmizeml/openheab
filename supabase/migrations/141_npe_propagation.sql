-- NETWORK PROPAGATION ENGINE (NPE)
-- verified_workflows defaults; workflow_compliance_status.

-- Extend verified_workflows
ALTER TABLE verified_workflows
  ADD COLUMN IF NOT EXISTS default_gate_mode BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS default_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS risk_category TEXT;

-- Workflow compliance status (org-level)
CREATE TABLE IF NOT EXISTS workflow_compliance_status (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  required BOOLEAN NOT NULL DEFAULT false,
  gate_mode BOOLEAN NOT NULL DEFAULT false,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  compliant BOOLEAN NOT NULL DEFAULT true,
  noncompliance_count_30d INTEGER NOT NULL DEFAULT 0,
  last_violation_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_workflow_compliance_org ON workflow_compliance_status(organization_id);
CREATE INDEX IF NOT EXISTS idx_workflow_compliance_compliant ON workflow_compliance_status(compliant) WHERE compliant = false;

ALTER TABLE workflow_compliance_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org workflow_compliance_status" ON workflow_compliance_status FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

CREATE TRIGGER update_workflow_compliance_status_updated_at
  BEFORE UPDATE ON workflow_compliance_status FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
