-- V6 — Organization Data Settings
-- Retention, export, audit settings

CREATE TABLE IF NOT EXISTS org_data_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  retention_days INTEGER NOT NULL DEFAULT 90,
  export_enabled BOOLEAN NOT NULL DEFAULT false,
  audit_enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_org_data_settings_org_id ON org_data_settings(organization_id);

COMMENT ON TABLE org_data_settings IS 'V6 organization data retention and privacy settings';
