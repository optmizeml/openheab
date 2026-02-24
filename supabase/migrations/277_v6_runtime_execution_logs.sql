-- V6 — Runtime Execution Logs
-- Track runtime node executions

CREATE TABLE IF NOT EXISTS runtime_execution_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  command_type TEXT NOT NULL CHECK (command_type IN ('RUN_TESTS', 'APPLY_PATCH', 'GIT_COMMIT', 'GIT_PUSH', 'CREATE_PR')),
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed', 'timeout')),
  duration_ms INTEGER,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  execution_event_id TEXT
);

CREATE INDEX idx_runtime_execution_logs_org_id ON runtime_execution_logs(organization_id);
CREATE INDEX idx_runtime_execution_logs_command_type ON runtime_execution_logs(command_type);
CREATE INDEX idx_runtime_execution_logs_created_at ON runtime_execution_logs(created_at DESC);

COMMENT ON TABLE runtime_execution_logs IS 'V6 runtime node execution logs (only predefined commands)';
