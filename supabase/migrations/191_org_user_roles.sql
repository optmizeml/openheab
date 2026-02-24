-- Org user roles (admin/operator/viewer)

ALTER TABLE organization_members
ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'operator'
CHECK (role IN ('admin', 'operator', 'viewer'));

CREATE INDEX IF NOT EXISTS idx_organization_members_role
ON organization_members(organization_id, role);

COMMENT ON COLUMN organization_members.role IS 'User role: admin (full control), operator (execute safe steps), viewer (read-only)';
