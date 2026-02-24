-- V7 — Authority Magic Shown Tracking
-- Track which action_families have shown the magic banner

CREATE TABLE IF NOT EXISTS authority_magic_shown (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  action_family TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, action_family)
);

CREATE INDEX idx_authority_magic_shown_org_id ON authority_magic_shown(organization_id);
CREATE INDEX idx_authority_magic_shown_action_family ON authority_magic_shown(action_family);

COMMENT ON TABLE authority_magic_shown IS 'V7 tracks which action_families have shown authority magic banner';
