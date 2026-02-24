/**
 * PROTOCOL / STANDARDIZATION ENGINE
 * 
 * ExecutionOS becomes an operational standard
 */

-- ProtocolSpec: Standardized operational protocol definitions
CREATE TABLE IF NOT EXISTS protocol_specs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  category TEXT NOT NULL CHECK (category IN ('finops', 'support', 'compliance', 'revenue', 'operations')),
  description TEXT NOT NULL,
  required_guarantees JSONB DEFAULT '[]', -- Array of guarantee type requirements
  required_commitments JSONB DEFAULT '[]', -- Array of commitment type requirements
  required_verification_strategies_count INTEGER NOT NULL DEFAULT 0,
  required_evidence_types JSONB DEFAULT '[]', -- Array of evidence type requirements
  required_sla_events JSONB DEFAULT '[]', -- Array of SLA event type requirements
  required_audit_fields JSONB DEFAULT '[]', -- Array of audit field requirements
  enforcement_rules_json JSONB DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(name, version)
);

CREATE INDEX IF NOT EXISTS idx_protocol_specs_category ON protocol_specs(category);
CREATE INDEX IF NOT EXISTS idx_protocol_specs_active ON protocol_specs(is_active) WHERE is_active = true;

-- RLS Policies
ALTER TABLE protocol_specs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active protocol specs"
  ON protocol_specs FOR SELECT
  USING (is_active = true);

CREATE POLICY "System can manage protocol specs"
  ON protocol_specs FOR ALL
  USING (true);

-- Protocol Compliance Reports: Track organization compliance with protocols
CREATE TABLE IF NOT EXISTS protocol_compliance_reports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  protocol_spec_id TEXT NOT NULL REFERENCES protocol_specs(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('compliant', 'partially_compliant', 'not_compliant')),
  missing_items JSONB DEFAULT '[]', -- Array of missing requirement descriptions
  risk_notes JSONB DEFAULT '[]', -- Array of risk notes
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  proof_pack_uri TEXT, -- URI to proof pack
  compliance_score DECIMAL(5, 2) CHECK (compliance_score >= 0 AND compliance_score <= 100),
  details JSONB DEFAULT '{}', -- Detailed compliance breakdown
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, protocol_spec_id)
);

CREATE INDEX IF NOT EXISTS idx_protocol_compliance_org_id ON protocol_compliance_reports(organization_id);
CREATE INDEX IF NOT EXISTS idx_protocol_compliance_status ON protocol_compliance_reports(status);
CREATE INDEX IF NOT EXISTS idx_protocol_compliance_spec_id ON protocol_compliance_reports(protocol_spec_id);

-- RLS Policies
ALTER TABLE protocol_compliance_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view compliance reports"
  ON protocol_compliance_reports FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = protocol_compliance_reports.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage compliance reports"
  ON protocol_compliance_reports FOR ALL
  USING (true);

-- Organization Protocol Enrollments: Track which protocols orgs are enrolled in
CREATE TABLE IF NOT EXISTS organization_protocol_enrollments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  protocol_spec_id TEXT NOT NULL REFERENCES protocol_specs(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  auto_enrolled BOOLEAN NOT NULL DEFAULT false,
  enrollment_config JSONB DEFAULT '{}', -- Configuration for auto-enrollment
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'withdrawn')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, protocol_spec_id)
);

CREATE INDEX IF NOT EXISTS idx_org_protocol_enrollments_org_id ON organization_protocol_enrollments(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_protocol_enrollments_status ON organization_protocol_enrollments(status) WHERE status = 'active';

-- RLS Policies
ALTER TABLE organization_protocol_enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view enrollments"
  ON organization_protocol_enrollments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = organization_protocol_enrollments.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage enrollments"
  ON organization_protocol_enrollments FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = organization_protocol_enrollments.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "System can manage enrollments"
  ON organization_protocol_enrollments FOR ALL
  USING (true);

-- Vendor Modules: Executable assurance packaging for vendors
CREATE TABLE IF NOT EXISTS vendor_modules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain_fingerprint TEXT NOT NULL, -- Hashed domain identifier
  module_category TEXT NOT NULL CHECK (module_category IN ('billing', 'support', 'subscription', 'compliance', 'other')),
  supported_protocols JSONB DEFAULT '[]', -- Array of protocol spec IDs
  playbooks JSONB DEFAULT '[]', -- Array of playbook definitions
  commitments_templates JSONB DEFAULT '[]', -- Array of commitment templates
  followup_templates JSONB DEFAULT '[]', -- Array of follow-up templates
  verification_templates JSONB DEFAULT '[]', -- Array of verification templates
  reliability_tier_requirement TEXT CHECK (reliability_tier_requirement IN ('stable', 'moderate', 'unstable')),
  is_verified BOOLEAN NOT NULL DEFAULT false,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vendor_modules_fingerprint ON vendor_modules(domain_fingerprint);
CREATE INDEX IF NOT EXISTS idx_vendor_modules_category ON vendor_modules(module_category);
CREATE INDEX IF NOT EXISTS idx_vendor_modules_verified ON vendor_modules(is_verified) WHERE is_verified = true;

-- RLS Policies
ALTER TABLE vendor_modules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view verified vendor modules"
  ON vendor_modules FOR SELECT
  USING (is_verified = true);

CREATE POLICY "System can manage vendor modules"
  ON vendor_modules FOR ALL
  USING (true);

-- Protocol Proof Packs: Extended proof packs with protocol compliance
CREATE TABLE IF NOT EXISTS protocol_proof_packs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  protocol_spec_id TEXT NOT NULL REFERENCES protocol_specs(id) ON DELETE CASCADE,
  compliance_report_id TEXT REFERENCES protocol_compliance_reports(id) ON DELETE SET NULL,
  proof_pack_uri TEXT NOT NULL,
  assurance_report_pdf_uri TEXT, -- Generated PDF report
  checklist_results JSONB DEFAULT '{}',
  compliance_evidence_summary JSONB DEFAULT '{}', -- Last 30 days evidence summary
  run_immutability_references JSONB DEFAULT '[]', -- Array of immutable run references
  audit_export_checksum TEXT, -- Checksum of audit export
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_protocol_proof_packs_org_id ON protocol_proof_packs(organization_id);
CREATE INDEX IF NOT EXISTS idx_protocol_proof_packs_spec_id ON protocol_proof_packs(protocol_spec_id);
CREATE INDEX IF NOT EXISTS idx_protocol_proof_packs_generated_at ON protocol_proof_packs(generated_at DESC);

-- RLS Policies
ALTER TABLE protocol_proof_packs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view proof packs"
  ON protocol_proof_packs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = protocol_proof_packs.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage proof packs"
  ON protocol_proof_packs FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_protocol_specs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_protocol_specs_updated_at
  BEFORE UPDATE ON protocol_specs
  FOR EACH ROW
  EXECUTE FUNCTION update_protocol_specs_updated_at();

CREATE TRIGGER update_protocol_compliance_reports_updated_at
  BEFORE UPDATE ON protocol_compliance_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_protocol_specs_updated_at();

CREATE TRIGGER update_org_protocol_enrollments_updated_at
  BEFORE UPDATE ON organization_protocol_enrollments
  FOR EACH ROW
  EXECUTE FUNCTION update_protocol_specs_updated_at();

CREATE TRIGGER update_vendor_modules_updated_at
  BEFORE UPDATE ON vendor_modules
  FOR EACH ROW
  EXECUTE FUNCTION update_protocol_specs_updated_at();

-- Insert default protocol specs
INSERT INTO protocol_specs (name, version, category, description, required_guarantees, required_commitments, required_verification_strategies_count, required_evidence_types, required_sla_events, required_audit_fields) VALUES
('FinOps Protocol', '1.0', 'finops', 'Standardized financial operations assurance protocol', 
 '["invoice_collection", "renewal_control", "waste_prevention"]'::jsonb,
 '["monthly_invoice", "renewal_notification"]'::jsonb,
 3,
 '["invoice", "renewal_decision", "cancellation"]'::jsonb,
 '["RunCompleted", "ManualAssistRequired"]'::jsonb,
 '["vendor", "amount", "date", "action"]'::jsonb),
('Invoice Assurance Protocol', '1.0', 'finops', 'Ensures all invoices are collected and verified',
 '["invoice_collection"]'::jsonb,
 '["monthly_invoice"]'::jsonb,
 1,
 '["invoice"]'::jsonb,
 '["RunCompleted"]'::jsonb,
 '["vendor", "amount", "date"]'::jsonb),
('Renewal Safety Protocol', '1.0', 'finops', 'Ensures no unapproved renewals occur',
 '["renewal_control"]'::jsonb,
 '["renewal_notification"]'::jsonb,
 1,
 '["renewal_decision", "cancellation"]'::jsonb,
 '["RunCompleted"]'::jsonb,
 '["vendor", "amount", "date", "action"]'::jsonb)
ON CONFLICT (name, version) DO NOTHING;
