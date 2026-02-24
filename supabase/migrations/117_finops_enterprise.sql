/**
 * FINOPS ENTERPRISE SUITE
 * 
 * Enterprise-ready FinOps Guardrails product
 */

-- Org-scoped guarantees (extends guarantees table)
ALTER TABLE guarantees ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_guarantees_organization_id ON guarantees(organization_id) WHERE organization_id IS NOT NULL;

-- FinOps Guarantee Templates: Pre-defined enterprise guarantees
CREATE TABLE IF NOT EXISTS finops_guarantee_templates (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  scope_template TEXT NOT NULL, -- Template for scope (e.g., "all invoices for {vendors}")
  default_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.8,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default FinOps guarantees
INSERT INTO finops_guarantee_templates (name, type, description, scope_template) VALUES
  ('all_invoices_collected', 'invoice_collection', 'All invoices collected', 'all invoices for {vendors}'),
  ('no_unapproved_renewals', 'subscription_protection', 'No unapproved renewals', 'all subscriptions for {vendors}'),
  ('subscription_waste_prevention', 'subscription_protection', 'Subscription waste prevention', 'all subscriptions for {vendors}')
ON CONFLICT (name) DO NOTHING;

-- Org FinOps Configuration
CREATE TABLE IF NOT EXISTS org_finops_config (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  approval_threshold_amount DECIMAL(10, 2), -- Amount threshold for owner approval
  auto_cancel_threshold DECIMAL(10, 2), -- Auto-cancel threshold under policy
  escalation_hours INTEGER NOT NULL DEFAULT 24, -- Hours before escalation to owner
  evidence_storage_path TEXT, -- Where invoices are stored
  enabled BOOLEAN NOT NULL DEFAULT false,
  setup_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id)
);

CREATE INDEX IF NOT EXISTS idx_org_finops_config_org_id ON org_finops_config(organization_id);

-- RLS Policies
ALTER TABLE org_finops_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view finops config"
  ON org_finops_config FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_finops_config.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can update finops config"
  ON org_finops_config FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_finops_config.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- Org Vendor Connections: Track which vendors are protected
CREATE TABLE IF NOT EXISTS org_vendor_connections (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vendor_name TEXT NOT NULL,
  domain TEXT NOT NULL,
  connected_by_user_id UUID NOT NULL REFERENCES auth.users(id),
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error')),
  device_session_id TEXT, -- References device_sessions if exists
  metadata JSONB DEFAULT '{}',
  UNIQUE(organization_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_org_vendor_connections_org_id ON org_vendor_connections(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_vendor_connections_status ON org_vendor_connections(status);

-- RLS Policies
ALTER TABLE org_vendor_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view vendor connections"
  ON org_vendor_connections FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_vendor_connections.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org members can create vendor connections"
  ON org_vendor_connections FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_vendor_connections.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

-- Approval Routing Rules: Define who approves what
CREATE TABLE IF NOT EXISTS approval_routing_rules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('amount_threshold', 'risk_level', 'action_type')),
  threshold_value DECIMAL(10, 2), -- For amount_threshold
  route_to_role TEXT NOT NULL CHECK (route_to_role IN ('owner', 'admin', 'operator')),
  escalation_hours INTEGER, -- Hours before escalation
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_routing_rules_org_id ON approval_routing_rules(organization_id);

-- RLS Policies
ALTER TABLE approval_routing_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view routing rules"
  ON approval_routing_rules FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = approval_routing_rules.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage routing rules"
  ON approval_routing_rules FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = approval_routing_rules.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- Deployment Proof Pack: Track deployment completion
CREATE TABLE IF NOT EXISTS deployment_proof_packs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  deployment_type TEXT NOT NULL DEFAULT 'finops' CHECK (deployment_type IN ('finops')),
  connected_vendors_count INTEGER NOT NULL DEFAULT 0,
  policies_set_count INTEGER NOT NULL DEFAULT 0,
  guarantees_enabled_count INTEGER NOT NULL DEFAULT 0,
  first_invoice_captured_at TIMESTAMPTZ,
  audit_trail_link TEXT,
  proof_json JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deployment_proof_packs_org_id ON deployment_proof_packs(organization_id);

-- RLS Policies
ALTER TABLE deployment_proof_packs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view proof packs"
  ON deployment_proof_packs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = deployment_proof_packs.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_org_finops_config_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_org_finops_config_updated_at
  BEFORE UPDATE ON org_finops_config
  FOR EACH ROW
  EXECUTE FUNCTION update_org_finops_config_updated_at();

CREATE TRIGGER update_approval_routing_rules_updated_at
  BEFORE UPDATE ON approval_routing_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_org_finops_config_updated_at();

CREATE TRIGGER update_deployment_proof_packs_updated_at
  BEFORE UPDATE ON deployment_proof_packs
  FOR EACH ROW
  EXECUTE FUNCTION update_org_finops_config_updated_at();
