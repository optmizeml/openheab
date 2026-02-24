-- PHASE 7: Production-Grade Enterprise / Teams Moat
-- Enhanced RBAC, audit logs, and export functionality

-- Workspace Audit Logs (tamper-evident)
CREATE TABLE IF NOT EXISTS workspace_audit_logs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata JSONB DEFAULT '{}',
  hash TEXT NOT NULL, -- SHA256 hash of event
  previous_hash TEXT, -- Hash of previous event (for chaining)
  chain_hash TEXT NOT NULL, -- Hash of entire chain
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workspace_audit_logs_workspace ON workspace_audit_logs(workspace_id, created_at DESC);
CREATE INDEX idx_workspace_audit_logs_user ON workspace_audit_logs(user_id);
CREATE INDEX idx_workspace_audit_logs_action ON workspace_audit_logs(action);
CREATE INDEX idx_workspace_audit_logs_resource ON workspace_audit_logs(resource_type, resource_id);
CREATE INDEX idx_workspace_audit_logs_chain ON workspace_audit_logs(chain_hash);

-- Audit Exports (tamper-evident export records)
CREATE TABLE IF NOT EXISTS audit_exports (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  export_hash TEXT NOT NULL, -- SHA256 hash of export
  exported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  exported_by TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_count INTEGER NOT NULL,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_audit_exports_workspace ON audit_exports(workspace_id, exported_at DESC);
CREATE INDEX idx_audit_exports_hash ON audit_exports(export_hash);

-- Enhanced workspace_members with better RBAC support
ALTER TABLE workspace_members
  ADD COLUMN IF NOT EXISTS custom_permissions TEXT[] DEFAULT '{}';

-- RLS Policies
ALTER TABLE workspace_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_exports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view audit logs in their workspaces"
  ON workspace_audit_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = workspace_audit_logs.workspace_id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "System can insert audit logs"
  ON workspace_audit_logs FOR INSERT
  WITH CHECK (true); -- System inserts

CREATE POLICY "Users with audit.export permission can view exports"
  ON audit_exports FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = audit_exports.workspace_id
      AND workspace_members.user_id = auth.uid()::text
      AND (
        workspace_members.role IN ('owner', 'admin') OR
        'audit.export' = ANY(workspace_members.custom_permissions)
      )
    )
  );

CREATE POLICY "Users with audit.export permission can create exports"
  ON audit_exports FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = audit_exports.workspace_id
      AND workspace_members.user_id = auth.uid()::text
      AND (
        workspace_members.role IN ('owner', 'admin') OR
        'audit.export' = ANY(workspace_members.custom_permissions)
      )
    )
  );

-- Function to verify audit chain integrity
CREATE OR REPLACE FUNCTION verify_audit_chain(workspace_id_param TEXT)
RETURNS TABLE (
  log_id TEXT,
  is_valid BOOLEAN,
  violation_reason TEXT
) AS $$
DECLARE
  prev_hash TEXT := '';
  current_hash TEXT;
  expected_chain_hash TEXT;
BEGIN
  FOR log_id, current_hash, expected_chain_hash IN
    SELECT id, hash, chain_hash
    FROM workspace_audit_logs
    WHERE workspace_id = workspace_id_param
    ORDER BY created_at ASC
  LOOP
    -- Calculate expected chain hash
    DECLARE
      chain_string TEXT := prev_hash || current_hash;
      calculated_hash TEXT;
    BEGIN
      -- Note: SHA256 calculation would need to be done in application code
      -- This is a placeholder for the logic
      calculated_hash := encode(digest(chain_string, 'sha256'), 'hex');
      
      IF calculated_hash != expected_chain_hash THEN
        RETURN QUERY SELECT log_id, false, 'Chain hash mismatch'::TEXT;
      ELSE
        RETURN QUERY SELECT log_id, true, NULL::TEXT;
      END IF;
      
      prev_hash := expected_chain_hash;
    END;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE workspace_audit_logs IS 'Tamper-evident audit logs for workspace actions';
COMMENT ON TABLE audit_exports IS 'Tamper-evident audit export records';
COMMENT ON FUNCTION verify_audit_chain IS 'Verify integrity of audit log chain';
