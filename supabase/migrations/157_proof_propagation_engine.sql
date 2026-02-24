-- PROOF PROPAGATION ENGINE (PPE) — Migration
-- Makes ExecutionOS verification links appear automatically in external systems

-- ========== SECTION 1: PROOF TARGETS ==========
CREATE TABLE IF NOT EXISTS proof_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL CHECK (system_name IN ('jira', 'zendesk', 'slack', 'xero', 'okta', 'email', 'custom')),
  target_type TEXT NOT NULL, -- ticket, invoice, user, message, record
  target_fingerprint TEXT NOT NULL, -- external record id hashed or redacted
  config_ref TEXT, -- points to stored integration config/credential ref
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, system_name, target_type, target_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_proof_targets_org ON proof_targets(organization_id);
CREATE INDEX IF NOT EXISTS idx_proof_targets_system ON proof_targets(system_name);
CREATE INDEX IF NOT EXISTS idx_proof_targets_enabled ON proof_targets(enabled) WHERE enabled = true;

-- ========== SECTION 2: PROOF PUBLICATIONS ==========
CREATE TABLE IF NOT EXISTS proof_publications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_fingerprint TEXT NOT NULL,
  execution_event_id TEXT NOT NULL,
  publication_type TEXT NOT NULL CHECK (publication_type IN ('comment', 'field_update', 'attachment', 'message')),
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'skipped_idempotent')),
  last_error TEXT,
  external_receipt_id TEXT, -- external system's receipt/confirmation ID
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proof_publications_org ON proof_publications(organization_id);
CREATE INDEX IF NOT EXISTS idx_proof_publications_status ON proof_publications(status) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS idx_proof_publications_event ON proof_publications(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_proof_publications_idempotency ON proof_publications(idempotency_key);

-- ========== SECTION 3: PROOF PUBLICATION RULES ==========
CREATE TABLE IF NOT EXISTS proof_publication_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  match_subject_types JSONB NOT NULL DEFAULT '[]'::jsonb, -- e.g. ["subscription","invoice","access"]
  match_states JSONB NOT NULL DEFAULT '[]'::jsonb, -- e.g. ["subscription_cancelled","invoice_paid"]
  min_finality TEXT NOT NULL CHECK (min_finality IN ('soft', 'firm', 'irreversible')),
  require_canonical BOOLEAN NOT NULL DEFAULT true,
  require_reliance TEXT CHECK (require_reliance IN ('advisory', 'safe_to_rely', 'must_rely')),
  publication_type TEXT NOT NULL CHECK (publication_type IN ('comment', 'field_update', 'attachment', 'message')),
  template_key TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proof_publication_rules_org ON proof_publication_rules(organization_id);
CREATE INDEX IF NOT EXISTS idx_proof_publication_rules_enabled ON proof_publication_rules(enabled) WHERE enabled = true;
CREATE INDEX IF NOT EXISTS idx_proof_publication_rules_system ON proof_publication_rules(system_name);

-- ========== SECTION 4: PROOF TEMPLATES ==========
CREATE TABLE IF NOT EXISTS proof_templates (
  template_key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body_md TEXT NOT NULL, -- must remain factual, no marketing
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed templates
INSERT INTO proof_templates (template_key, title, body_md) VALUES
  ('reference_only', 'Execution Reference', 'Execution reference: {execution_event_id}\nVerify: {verify_url}'),
  ('firm_notice', 'Finalized Outcome', 'This outcome is finalized (firm). Reference: {execution_event_id}\nVerify: {verify_url}'),
  ('irreversible_notice', 'Irreversible Outcome', 'This outcome is irreversible. Reference: {execution_event_id}\nVerify: {verify_url}')
ON CONFLICT (template_key) DO NOTHING;

-- RLS
ALTER TABLE proof_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_publication_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_templates ENABLE ROW LEVEL SECURITY;

-- RLS Policies (organization-scoped)
CREATE POLICY proof_targets_org ON proof_targets
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY proof_publications_org ON proof_publications
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY proof_publication_rules_org ON proof_publication_rules
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY proof_templates_public ON proof_templates
  FOR SELECT USING (true); -- Templates are public
