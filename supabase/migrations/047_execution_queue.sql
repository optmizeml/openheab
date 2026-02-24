-- Execution Queue Tables
-- PHASE 20: Durable Execution Queue + Workers

-- Execution Jobs
CREATE TABLE IF NOT EXISTS execution_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  run_id TEXT NOT NULL,
  step_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload JSONB NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed', 'failed', 'retrying', 'cancelled')),
  attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 3,
  error TEXT,
  result JSONB,
  retry_after TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_execution_jobs_user_id ON execution_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_status ON execution_jobs(status);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_idempotency_key ON execution_jobs(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_run_id ON execution_jobs(run_id);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_step_id ON execution_jobs(step_id);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_priority ON execution_jobs(priority);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_created_at ON execution_jobs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_started_at ON execution_jobs(started_at);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_retry_after ON execution_jobs(retry_after) WHERE retry_after IS NOT NULL;

-- Composite index for efficient job retrieval
CREATE INDEX IF NOT EXISTS idx_execution_jobs_user_status_priority ON execution_jobs(user_id, status, priority DESC, created_at ASC);

-- RLS Policies
ALTER TABLE execution_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own jobs"
  ON execution_jobs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own jobs"
  ON execution_jobs FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "System can update jobs"
  ON execution_jobs FOR UPDATE
  USING (true); -- System updates (workers)

-- Function to check idempotency
CREATE OR REPLACE FUNCTION check_job_idempotency(
  p_idempotency_key TEXT,
  p_user_id TEXT
)
RETURNS TABLE (
  id TEXT,
  status TEXT,
  result JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    execution_jobs.id,
    execution_jobs.status,
    execution_jobs.result
  FROM execution_jobs
  WHERE execution_jobs.idempotency_key = p_idempotency_key
    AND execution_jobs.user_id = p_user_id
  ORDER BY execution_jobs.created_at DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE execution_jobs IS 'Durable execution queue with idempotency and retry support';
COMMENT ON FUNCTION check_job_idempotency IS 'Check if job with idempotency key already exists';
