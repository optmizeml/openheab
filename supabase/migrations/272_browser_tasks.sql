-- ExecutionOS V5 — Browser tasks. Controlled browser automation plane.

CREATE TYPE browser_task_status AS ENUM ('queued', 'running', 'needs_user_action', 'completed', 'failed', 'expired');

CREATE TABLE IF NOT EXISTS browser_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  target_system TEXT NOT NULL,
  action_family TEXT NOT NULL,
  status browser_task_status NOT NULL DEFAULT 'queued',
  step_limit INTEGER NOT NULL DEFAULT 10,
  idempotency_key TEXT NOT NULL,
  required_scopes JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_browser_tasks_org_status ON browser_tasks(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_browser_tasks_device_status ON browser_tasks(device_id, status);

COMMENT ON TABLE browser_tasks IS 'V5: Controlled sidecar browser automation. No PII; URLs hashed or domain+path only.';

ALTER TABLE browser_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_browser_tasks" ON browser_tasks FOR ALL TO service_role USING (true) WITH CHECK (true);
