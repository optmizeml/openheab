-- ExecutionOS — Task intake (Jarvis). INTERNAL_UI. privacy_mode strict = hashes only.

CREATE TABLE IF NOT EXISTS task_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'planned', 'executing', 'completed', 'blocked', 'needs_user_action')),
  input_hash TEXT,
  extracted_subject_type TEXT,
  extracted_subject_fingerprint TEXT,
  desired_outcome TEXT,
  plan_summary TEXT,
  execution_event_id TEXT,
  explanation JSONB,
  privacy_mode TEXT NOT NULL DEFAULT 'strict' CHECK (privacy_mode IN ('strict', 'standard'))
);

CREATE INDEX IF NOT EXISTS idx_task_requests_org ON task_requests(organization_id);
CREATE INDEX IF NOT EXISTS idx_task_requests_status ON task_requests(status);
CREATE INDEX IF NOT EXISTS idx_task_requests_created ON task_requests(created_at DESC);

COMMENT ON TABLE task_requests IS 'v2.4 Jarvis: Task intake. strict = store only hashes + minimal structured fields.';

ALTER TABLE task_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_task_requests" ON task_requests FOR ALL TO service_role USING (true) WITH CHECK (true);
