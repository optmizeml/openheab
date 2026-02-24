-- V6 — Organization Roles (RBAC)
-- owner, admin, operator, viewer

CREATE TABLE IF NOT EXISTS org_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'operator', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, user_id)
);

CREATE INDEX idx_org_roles_org_id ON org_roles(organization_id);
CREATE INDEX idx_org_roles_user_id ON org_roles(user_id);
CREATE INDEX idx_org_roles_role ON org_roles(role);

COMMENT ON TABLE org_roles IS 'V6 role-based access control for organizations';
