-- Team Workspaces + Handoffs Tables
-- PHASE 23: Team Workspaces + Handoffs

-- Workspaces
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  owner_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Workspace Members
CREATE TABLE IF NOT EXISTS workspace_members (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  permissions JSONB,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(workspace_id, user_id)
);

-- Shared Responsibilities
CREATE TABLE IF NOT EXISTS shared_responsibilities (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  assigned_to JSONB NOT NULL, -- Array of user IDs
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Handoffs
CREATE TABLE IF NOT EXISTS handoffs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  from_user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  to_user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  task_title TEXT NOT NULL,
  task_description TEXT,
  context TEXT,
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'completed')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  rejection_reason TEXT
);

-- Handoff Events
CREATE TABLE IF NOT EXISTS handoff_events (
  id TEXT PRIMARY KEY,
  handoff_id TEXT NOT NULL REFERENCES handoffs(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('created', 'accepted', 'rejected', 'completed', 'updated')),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Approval Chains
CREATE TABLE IF NOT EXISTS approval_chains (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  levels JSONB NOT NULL, -- Array of ApprovalLevel
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Approval Requests
CREATE TABLE IF NOT EXISTS approval_requests (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  chain_id TEXT NOT NULL REFERENCES approval_chains(id) ON DELETE CASCADE,
  requestor_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('task', 'execution', 'expense', 'document', 'other')),
  item_id TEXT NOT NULL,
  item_title TEXT NOT NULL,
  item_description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  current_level INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Approvals
CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES approval_requests(id) ON DELETE CASCADE,
  level INTEGER NOT NULL,
  approver_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_workspaces_owner_id ON workspaces(owner_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace_id ON workspace_members(workspace_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_user_id ON workspace_members(user_id);
CREATE INDEX IF NOT EXISTS idx_shared_responsibilities_workspace_id ON shared_responsibilities(workspace_id);
CREATE INDEX IF NOT EXISTS idx_handoffs_workspace_id ON handoffs(workspace_id);
CREATE INDEX IF NOT EXISTS idx_handoffs_from_user_id ON handoffs(from_user_id);
CREATE INDEX IF NOT EXISTS idx_handoffs_to_user_id ON handoffs(to_user_id);
CREATE INDEX IF NOT EXISTS idx_handoffs_status ON handoffs(status);
CREATE INDEX IF NOT EXISTS idx_handoff_events_handoff_id ON handoff_events(handoff_id);
CREATE INDEX IF NOT EXISTS idx_approval_chains_workspace_id ON approval_chains(workspace_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_workspace_id ON approval_requests(workspace_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_chain_id ON approval_requests(chain_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_requestor_id ON approval_requests(requestor_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_status ON approval_requests(status);
CREATE INDEX IF NOT EXISTS idx_approvals_request_id ON approvals(request_id);
CREATE INDEX IF NOT EXISTS idx_approvals_approver_id ON approvals(approver_id);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status);

-- RLS Policies
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE handoff_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_chains ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view workspaces they're members of"
  ON workspaces FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = workspaces.id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create workspaces"
  ON workspaces FOR INSERT
  WITH CHECK (auth.uid()::text = owner_id);

CREATE POLICY "Owners and admins can update workspaces"
  ON workspaces FOR UPDATE
  USING (
    auth.uid()::text = owner_id OR
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = workspaces.id
      AND workspace_members.user_id = auth.uid()::text
      AND workspace_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Users can view workspace members"
  ON workspace_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members wm
      WHERE wm.workspace_id = workspace_members.workspace_id
      AND wm.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Owners and admins can add members"
  ON workspace_members FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = workspace_members.workspace_id
      AND workspace_members.user_id = auth.uid()::text
      AND workspace_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Users can view shared responsibilities in their workspaces"
  ON shared_responsibilities FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = shared_responsibilities.workspace_id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Workspace members can create shared responsibilities"
  ON shared_responsibilities FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = shared_responsibilities.workspace_id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can view handoffs they're involved in"
  ON handoffs FOR SELECT
  USING (
    auth.uid()::text = from_user_id OR
    auth.uid()::text = to_user_id
  );

CREATE POLICY "Users can create handoffs"
  ON handoffs FOR INSERT
  WITH CHECK (auth.uid()::text = from_user_id);

CREATE POLICY "Users can update their own handoffs"
  ON handoffs FOR UPDATE
  USING (
    auth.uid()::text = from_user_id OR
    auth.uid()::text = to_user_id
  );

CREATE POLICY "Users can view handoff events for their handoffs"
  ON handoff_events FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM handoffs
      WHERE handoffs.id = handoff_events.handoff_id
      AND (handoffs.from_user_id = auth.uid()::text OR handoffs.to_user_id = auth.uid()::text)
    )
  );

CREATE POLICY "System can create handoff events"
  ON handoff_events FOR INSERT
  WITH CHECK (true); -- System inserts

CREATE POLICY "Users can view approval chains in their workspaces"
  ON approval_chains FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = approval_chains.workspace_id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Admins can manage approval chains"
  ON approval_chains FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = approval_chains.workspace_id
      AND workspace_members.user_id = auth.uid()::text
      AND workspace_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Users can view approval requests they're involved in"
  ON approval_requests FOR SELECT
  USING (
    auth.uid()::text = requestor_id OR
    EXISTS (
      SELECT 1 FROM approvals
      WHERE approvals.request_id = approval_requests.id
      AND approvals.approver_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create approval requests"
  ON approval_requests FOR INSERT
  WITH CHECK (auth.uid()::text = requestor_id);

CREATE POLICY "Users can view approvals for their requests"
  ON approvals FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM approval_requests
      WHERE approval_requests.id = approvals.request_id
      AND (approval_requests.requestor_id = auth.uid()::text OR approvals.approver_id = auth.uid()::text)
    )
  );

CREATE POLICY "Approvers can update their approvals"
  ON approvals FOR UPDATE
  USING (auth.uid()::text = approver_id);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS update_workspaces_updated_at ON workspaces;
CREATE TRIGGER update_workspaces_updated_at
  BEFORE UPDATE ON workspaces
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_shared_responsibilities_updated_at ON shared_responsibilities;
CREATE TRIGGER update_shared_responsibilities_updated_at
  BEFORE UPDATE ON shared_responsibilities
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_approval_chains_updated_at ON approval_chains;
CREATE TRIGGER update_approval_chains_updated_at
  BEFORE UPDATE ON approval_chains
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

COMMENT ON TABLE workspaces IS 'Team workspaces';
COMMENT ON TABLE workspace_members IS 'Workspace members with roles';
COMMENT ON TABLE shared_responsibilities IS 'Shared responsibilities across team';
COMMENT ON TABLE handoffs IS 'Task handoffs between team members';
COMMENT ON TABLE handoff_events IS 'Events tracking handoff lifecycle';
COMMENT ON TABLE approval_chains IS 'Multi-level approval chains';
COMMENT ON TABLE approval_requests IS 'Approval requests flowing through chains';
COMMENT ON TABLE approvals IS 'Individual approvals within requests';
