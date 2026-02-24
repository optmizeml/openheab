-- Sandbox Runs Tables
-- PHASE 18: Secure Code Sandbox + Verified Outputs

-- Sandbox Runs
CREATE TABLE IF NOT EXISTS sandbox_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  runtime TEXT NOT NULL CHECK (runtime IN ('python', 'node')),
  code TEXT NOT NULL,
  stdin TEXT,
  timeout INTEGER DEFAULT 30, -- seconds
  memory_limit INTEGER DEFAULT 128, -- MB
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'timeout')),
  stdout TEXT,
  stderr TEXT,
  exit_code INTEGER,
  execution_time INTEGER, -- milliseconds
  error TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Sandbox Artifacts
CREATE TABLE IF NOT EXISTS sandbox_artifacts (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES sandbox_runs(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('stdout', 'stderr', 'file', 'log')),
  content TEXT NOT NULL,
  path TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sandbox_runs_user_id ON sandbox_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_sandbox_runs_created_at ON sandbox_runs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sandbox_runs_status ON sandbox_runs(status);
CREATE INDEX IF NOT EXISTS idx_sandbox_artifacts_run_id ON sandbox_artifacts(run_id);
CREATE INDEX IF NOT EXISTS idx_sandbox_artifacts_type ON sandbox_artifacts(type);

-- RLS Policies
ALTER TABLE sandbox_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE sandbox_artifacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own sandbox runs"
  ON sandbox_runs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own sandbox runs"
  ON sandbox_runs FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own sandbox runs"
  ON sandbox_runs FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own artifacts"
  ON sandbox_artifacts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM sandbox_runs
      WHERE sandbox_runs.id = sandbox_artifacts.run_id
      AND sandbox_runs.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create their own artifacts"
  ON sandbox_artifacts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM sandbox_runs
      WHERE sandbox_runs.id = sandbox_artifacts.run_id
      AND sandbox_runs.user_id = auth.uid()::text
    )
  );

COMMENT ON TABLE sandbox_runs IS 'Stores sandbox code execution runs with captured outputs';
COMMENT ON TABLE sandbox_artifacts IS 'Stores artifacts (stdout, stderr, files) from sandbox runs';
