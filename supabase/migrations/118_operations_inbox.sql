/**
 * OPERATIONS INBOX LAYER (SYSTEM OF WORK)
 * 
 * ExecutionOS becomes the company's operations inbox
 */

-- OperationItem: Unit of operational responsibility
CREATE TABLE IF NOT EXISTS operation_items (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('email', 'webhook', 'api', 'executionos', 'portal', 'manual')),
  category TEXT NOT NULL DEFAULT 'unknown' CHECK (category IN ('billing', 'refund', 'access', 'vendor', 'compliance', 'account', 'unknown')),
  summary TEXT NOT NULL,
  details JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'triaging', 'assigned', 'executing', 'waiting', 'resolved')),
  assigned_to_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  handled_by TEXT NOT NULL DEFAULT 'human' CHECK (handled_by IN ('system', 'human')),
  related_run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  related_guarantee_id TEXT REFERENCES guarantees(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  due_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  resolution_summary TEXT,
  resolution_proof_id TEXT, -- References proof_anchors or action_records
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operation_items_org_id ON operation_items(organization_id);
CREATE INDEX IF NOT EXISTS idx_operation_items_status ON operation_items(status);
CREATE INDEX IF NOT EXISTS idx_operation_items_assigned_to ON operation_items(assigned_to_user_id) WHERE assigned_to_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_operation_items_category ON operation_items(category);
CREATE INDEX IF NOT EXISTS idx_operation_items_priority ON operation_items(priority);
CREATE INDEX IF NOT EXISTS idx_operation_items_due_at ON operation_items(due_at) WHERE due_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_operation_items_created_at ON operation_items(created_at DESC);

-- RLS Policies
ALTER TABLE operation_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view operation items"
  ON operation_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = operation_items.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org members can create operation items"
  ON operation_items FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = operation_items.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org members can update operation items"
  ON operation_items FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = operation_items.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

-- OperationItem Triage Log: Track triage decisions
CREATE TABLE IF NOT EXISTS operation_item_triage_log (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  operation_item_id TEXT NOT NULL REFERENCES operation_items(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('system_auto', 'system_with_approval', 'human_operator', 'human_owner')),
  reason TEXT NOT NULL,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5,
  triaged_by_user_id UUID REFERENCES auth.users(id),
  triaged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_operation_item_triage_log_item_id ON operation_item_triage_log(operation_item_id);
CREATE INDEX IF NOT EXISTS idx_operation_item_triage_log_decision ON operation_item_triage_log(decision);

-- RLS Policies
ALTER TABLE operation_item_triage_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view triage log"
  ON operation_item_triage_log FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM operation_items
      WHERE operation_items.id = operation_item_triage_log.operation_item_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = operation_items.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can insert triage log"
  ON operation_item_triage_log FOR INSERT
  WITH CHECK (true);

-- OperationItem Assignment History: Track assignment changes
CREATE TABLE IF NOT EXISTS operation_item_assignments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  operation_item_id TEXT NOT NULL REFERENCES operation_items(id) ON DELETE CASCADE,
  assigned_to_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_by_user_id UUID REFERENCES auth.users(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unassigned_at TIMESTAMPTZ,
  reason TEXT,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_operation_item_assignments_item_id ON operation_item_assignments(operation_item_id);
CREATE INDEX IF NOT EXISTS idx_operation_item_assignments_assigned_to ON operation_item_assignments(assigned_to_user_id) WHERE unassigned_at IS NULL;

-- RLS Policies
ALTER TABLE operation_item_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view assignments"
  ON operation_item_assignments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM operation_items
      WHERE operation_items.id = operation_item_assignments.operation_item_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = operation_items.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Org members can create assignments"
  ON operation_item_assignments FOR INSERT
  WITH CHECK (true);

-- Email Ingestion Rules: Map email patterns to OperationItems
CREATE TABLE IF NOT EXISTS email_ingestion_rules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  pattern_type TEXT NOT NULL CHECK (pattern_type IN ('subject', 'from', 'body', 'attachment')),
  pattern TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('billing', 'refund', 'access', 'vendor', 'compliance', 'account')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  auto_triage_decision TEXT CHECK (auto_triage_decision IN ('system_auto', 'system_with_approval', 'human_operator', 'human_owner')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_ingestion_rules_org_id ON email_ingestion_rules(organization_id);
CREATE INDEX IF NOT EXISTS idx_email_ingestion_rules_enabled ON email_ingestion_rules(enabled) WHERE enabled = true;

-- RLS Policies
ALTER TABLE email_ingestion_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view email rules"
  ON email_ingestion_rules FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = email_ingestion_rules.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage email rules"
  ON email_ingestion_rules FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = email_ingestion_rules.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- Webhook Ingestion Endpoints: External tools send events
CREATE TABLE IF NOT EXISTS webhook_ingestion_endpoints (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  endpoint_path TEXT NOT NULL UNIQUE,
  secret_token TEXT NOT NULL,
  category_mapping JSONB DEFAULT '{}', -- Maps webhook event types to categories
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_ingestion_endpoints_org_id ON webhook_ingestion_endpoints(organization_id);
CREATE INDEX IF NOT EXISTS idx_webhook_ingestion_endpoints_path ON webhook_ingestion_endpoints(endpoint_path);

-- RLS Policies
ALTER TABLE webhook_ingestion_endpoints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins can manage webhook endpoints"
  ON webhook_ingestion_endpoints FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = webhook_ingestion_endpoints.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- Triggers
CREATE OR REPLACE FUNCTION update_operation_items_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_operation_items_updated_at
  BEFORE UPDATE ON operation_items
  FOR EACH ROW
  EXECUTE FUNCTION update_operation_items_updated_at();

CREATE TRIGGER update_email_ingestion_rules_updated_at
  BEFORE UPDATE ON email_ingestion_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_operation_items_updated_at();

CREATE TRIGGER update_webhook_ingestion_endpoints_updated_at
  BEFORE UPDATE ON webhook_ingestion_endpoints
  FOR EACH ROW
  EXECUTE FUNCTION update_operation_items_updated_at();
