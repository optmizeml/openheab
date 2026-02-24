-- EXECUTIONOS — TEAMS & ORGANIZATIONS
-- Shared ownership of responsibilities

-- Organizations: Company/team entities
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  billing_owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organizations_owner_user_id ON organizations(owner_user_id);
CREATE INDEX idx_organizations_billing_owner_user_id ON organizations(billing_owner_user_id);

-- Organization Members: Users belonging to organizations
CREATE TABLE IF NOT EXISTS organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'operator', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, user_id)
);

CREATE INDEX idx_organization_members_organization_id ON organization_members(organization_id);
CREATE INDEX idx_organization_members_user_id ON organization_members(user_id);
CREATE INDEX idx_organization_members_role ON organization_members(role);

-- Responsibility Assignments: Route needs_you to specific users
CREATE TABLE IF NOT EXISTS responsibility_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES responsibilities(id) ON DELETE CASCADE,
  assigned_to_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(responsibility_id)
);

CREATE INDEX idx_responsibility_assignments_responsibility_id ON responsibility_assignments(responsibility_id);
CREATE INDEX idx_responsibility_assignments_assigned_to_user_id ON responsibility_assignments(assigned_to_user_id);

-- Organization Activity Log: Track all organization actions
CREATE TABLE IF NOT EXISTS organization_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL, -- 'created_responsibility', 'resolved_blocked_step', 'cancelled_run', 'payment_updated', etc.
  entity_type TEXT NOT NULL, -- 'responsibility', 'run', 'subscription', etc.
  entity_id UUID,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organization_activity_organization_id ON organization_activity(organization_id);
CREATE INDEX idx_organization_activity_user_id ON organization_activity(user_id);
CREATE INDEX idx_organization_activity_created_at ON organization_activity(created_at DESC);
CREATE INDEX idx_organization_activity_action ON organization_activity(action);

-- Organization Invites: Email-based invites with tokens
CREATE TABLE IF NOT EXISTS organization_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'operator', 'viewer')),
  token TEXT NOT NULL UNIQUE,
  invited_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organization_invites_organization_id ON organization_invites(organization_id);
CREATE INDEX idx_organization_invites_email ON organization_invites(email);
CREATE INDEX idx_organization_invites_token ON organization_invites(token);
CREATE INDEX idx_organization_invites_expires_at ON organization_invites(expires_at);

-- Update responsibilities to support organization ownership
ALTER TABLE responsibilities ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
CREATE INDEX idx_responsibilities_organization_id ON responsibilities(organization_id);

-- Update subscriptions to support organization billing
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
CREATE INDEX idx_subscriptions_organization_id ON subscriptions(organization_id);

-- RLS Policies
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE responsibility_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_invites ENABLE ROW LEVEL SECURITY;

-- Organizations: Members can view their organizations
CREATE POLICY "Members can view their organizations"
  ON organizations FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = organizations.id
      AND organization_members.user_id = auth.uid()
    )
  );

-- Organization Members: Users can view members of their organizations
CREATE POLICY "Users can view members of their organizations"
  ON organization_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = organization_members.organization_id
      AND om.user_id = auth.uid()
    )
  );

-- Organization Members: Admins and owners can manage members
CREATE POLICY "Admins can manage members"
  ON organization_members FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = organization_members.organization_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );

-- Responsibility Assignments: Visible to organization members
CREATE POLICY "Organization members can view assignments"
  ON responsibility_assignments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM responsibilities r
      LEFT JOIN organizations o ON r.organization_id = o.id
      WHERE r.id = responsibility_assignments.responsibility_id
      AND (
        r.user_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM organization_members om
          WHERE om.organization_id = o.id
          AND om.user_id = auth.uid()
        )
      )
    )
  );

-- Organization Activity: Members can view activity
CREATE POLICY "Members can view organization activity"
  ON organization_activity FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = organization_activity.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

-- Organization Invites: Inviters can view/manage invites
CREATE POLICY "Inviters can manage invites"
  ON organization_invites FOR ALL
  USING (
    invited_by_user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = organization_invites.organization_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );
