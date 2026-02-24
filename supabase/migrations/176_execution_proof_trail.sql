-- Phase 43: Execution proof trail — audit-grade what ran, why, what it touched (no PII)

CREATE TABLE IF NOT EXISTS execution_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  execution_event_id TEXT NULL,
  plane TEXT NOT NULL CHECK (plane IN ('connectors', 'sidecar', 'runtime_node')),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'succeeded', 'failed', 'skipped')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ NULL,
  last_error_code TEXT NULL,
  idempotency_key TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_execution_runs_org ON execution_runs(org_id);
CREATE INDEX IF NOT EXISTS idx_execution_runs_started ON execution_runs(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_execution_runs_event ON execution_runs(execution_event_id) WHERE execution_event_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS execution_run_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES execution_runs(id) ON DELETE CASCADE,
  step_index INT NOT NULL,
  action_key TEXT NOT NULL,
  provider TEXT NULL,
  result_status TEXT NOT NULL DEFAULT 'pending' CHECK (result_status IN ('pending', 'succeeded', 'failed', 'skipped')),
  safe_detail_json JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_execution_run_steps_run ON execution_run_steps(run_id);

ALTER TABLE execution_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_runs" ON execution_runs;
CREATE POLICY "Service role execution_runs" ON execution_runs FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE execution_run_steps ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_run_steps" ON execution_run_steps;
CREATE POLICY "Service role execution_run_steps" ON execution_run_steps FOR ALL TO service_role USING (true) WITH CHECK (true);
