-- V8 — Runtime Execution Audit
-- Never store raw output publicly

CREATE TABLE IF NOT EXISTS runtime_execution_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  command_enum TEXT NOT NULL CHECK (command_enum IN ('npm_test', 'git_status', 'git_add_commit', 'git_push', 'patch_apply')),
  duration_ms INTEGER NOT NULL,
  exit_code INTEGER,
  truncated_output_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_runtime_execution_audit_org_hash ON runtime_execution_audit(org_id_hash);
CREATE INDEX idx_runtime_execution_audit_command ON runtime_execution_audit(command_enum);
CREATE INDEX idx_runtime_execution_audit_created_at ON runtime_execution_audit(created_at DESC);

COMMENT ON TABLE runtime_execution_audit IS 'V8 runtime execution audit (no raw output, only hash)';
