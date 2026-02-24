-- Team OS Tables
-- PHASE 11: Team OS (Enterprise Moat)

-- Teams
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Team Members
CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  permissions TEXT[] DEFAULT '{}',
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(team_id, user_id)
);

-- Shared Responsibilities
CREATE TABLE IF NOT EXISTS shared_responsibilities (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  assigned_to TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'blocked')),
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Approval Chains
CREATE TABLE IF NOT EXISTS approval_chains (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  steps JSONB NOT NULL, -- Array of ApprovalStep
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Approval Requests
CREATE TABLE IF NOT EXISTS approval_requests (
  id TEXT PRIMARY KEY,
  approval_chain_id TEXT NOT NULL REFERENCES approval_chains(id) ON DELETE CASCADE,
  run_id TEXT NOT NULL,
  requested_by TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  current_step INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  steps JSONB NOT NULL, -- Array of ApprovalStepStatus
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Org Memory (SOPs, Playbooks, Templates, Knowledge)
CREATE TABLE IF NOT EXISTS org_memory (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('sop', 'playbook', 'template', 'knowledge')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags TEXT[] DEFAULT '{}',
  created_by TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  usage_count INTEGER DEFAULT 0
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  details JSONB DEFAULT '{}',
  timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_teams_organization_id ON teams(organization_id);
CREATE INDEX IF NOT EXISTS idx_team_members_team_id ON team_members(team_id);
CREATE INDEX IF NOT EXISTS idx_team_members_user_id ON team_members(user_id);
CREATE INDEX IF NOT EXISTS idx_shared_responsibilities_team_id ON shared_responsibilities(team_id);
CREATE INDEX IF NOT EXISTS idx_shared_responsibilities_assigned_to ON shared_responsibilities(assigned_to);
CREATE INDEX IF NOT EXISTS idx_approval_chains_team_id ON approval_chains(team_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_chain_id ON approval_requests(approval_chain_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_run_id ON approval_requests(run_id);
CREATE INDEX IF NOT EXISTS idx_org_memory_organization_id ON org_memory(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_memory_type ON org_memory(type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_organization_id ON audit_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_team_id ON audit_logs(team_id);

-- RLS Policies
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_chains ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Teams: Users can view teams in their organization
CREATE POLICY "Users can view teams in their organization"
  ON teams FOR SELECT
  USING (true); -- Would need organization membership check

-- Team Members: Users can view members of teams they belong to
CREATE POLICY "Users can view team members"
  ON team_members FOR SELECT
  USING (
    auth.uid()::text = user_id OR
    EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.team_id = team_members.team_id
      AND tm.user_id = auth.uid()::text
    )
  );

-- Shared Responsibilities: Team members can view responsibilities
CREATE POLICY "Team members can view shared responsibilities"
  ON shared_responsibilities FOR SELECT
  USING (
    auth.uid()::text = assigned_to OR
    EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.team_id = shared_responsibilities.team_id
      AND tm.user_id = auth.uid()::text
    )
  );

-- Approval Chains: Team admins can manage
CREATE POLICY "Team admins can manage approval chains"
  ON approval_chains FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.team_id = approval_chains.team_id
      AND tm.user_id = auth.uid()::text
      AND tm.role IN ('owner', 'admin')
    )
  );

-- Approval Requests: Requesters and approvers can view
CREATE POLICY "Users can view relevant approval requests"
  ON approval_requests FOR SELECT
  USING (
    auth.uid()::text = requested_by OR
    EXISTS (
      SELECT 1 FROM approval_chains ac
      JOIN team_members tm ON tm.team_id = ac.team_id
      WHERE ac.id = approval_requests.approval_chain_id
      AND tm.user_id = auth.uid()::text
    )
  );

-- Org Memory: Organization members can view
CREATE POLICY "Organization members can view org memory"
  ON org_memory FOR SELECT
  USING (true); -- Would need organization membership check

-- Audit Logs: Organization admins can view
CREATE POLICY "Organization admins can view audit logs"
  ON audit_logs FOR SELECT
  USING (true); -- Would need organization admin check

-- Triggers
CREATE OR REPLACE FUNCTION update_teams_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_teams_updated_at ON teams;
CREATE TRIGGER update_teams_updated_at
  BEFORE UPDATE ON teams
  FOR EACH ROW
  EXECUTE FUNCTION update_teams_updated_at();

CREATE OR REPLACE FUNCTION update_org_memory_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_org_memory_updated_at ON org_memory;
CREATE TRIGGER update_org_memory_updated_at
  BEFORE UPDATE ON org_memory
  FOR EACH ROW
  EXECUTE FUNCTION update_org_memory_updated_at();

COMMENT ON TABLE teams IS 'Teams within organizations for shared responsibilities';
COMMENT ON TABLE team_members IS 'Members of teams with roles and permissions';
COMMENT ON TABLE shared_responsibilities IS 'Shared responsibilities assigned to team members';
COMMENT ON TABLE approval_chains IS 'Approval workflows for team actions';
COMMENT ON TABLE approval_requests IS 'Approval requests following approval chains';
COMMENT ON TABLE org_memory IS 'Organizational memory: SOPs, playbooks, templates, knowledge';
COMMENT ON TABLE audit_logs IS 'Audit trail for all team and organization actions';
