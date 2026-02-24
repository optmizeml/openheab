-- VENDOR NATIVE ENFORCEMENT LAYER (VNEL)
-- Delegated workflows, delegation intents, counterparty delegation_mode.

-- ========== SECTION 1: DELEGATED WORKFLOW CONTRACT ==========
CREATE TABLE IF NOT EXISTS delegated_workflows (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  execution_mode TEXT NOT NULL CHECK (execution_mode IN ('assist', 'execute', 'enforce')),
  authority_required BOOLEAN NOT NULL DEFAULT true,
  requires_attestation BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_delegated_workflows_org ON delegated_workflows(organization_id);
CREATE INDEX IF NOT EXISTS idx_delegated_workflows_system ON delegated_workflows(external_system);

-- Delegation intents (record of each delegate/execute request)
CREATE TABLE IF NOT EXISTS delegation_intents (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  tracking_id TEXT NOT NULL UNIQUE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  intended_action TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'completed', 'failed', 'denied', 'review')),
  run_id TEXT,
  final_state TEXT,
  attestation_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_delegation_intents_tracking ON delegation_intents(tracking_id);
CREATE INDEX IF NOT EXISTS idx_delegation_intents_org ON delegation_intents(organization_id);
CREATE INDEX IF NOT EXISTS idx_delegation_intents_status ON delegation_intents(status);

-- ========== SECTION 4: COUNTERPARTY DELEGATION MODE ==========
ALTER TABLE counterparty_links
  ADD COLUMN IF NOT EXISTS delegation_mode BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delegation_callback_url TEXT;

-- RLS
ALTER TABLE delegated_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE delegation_intents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org delegated_workflows" ON delegated_workflows FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org delegation_intents" ON delegation_intents FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Triggers
CREATE TRIGGER update_delegated_workflows_updated_at
  BEFORE UPDATE ON delegated_workflows FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_delegation_intents_updated_at
  BEFORE UPDATE ON delegation_intents FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
