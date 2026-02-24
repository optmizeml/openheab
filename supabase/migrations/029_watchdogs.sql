-- Watchdog Tables

-- Recovery Reports
CREATE TABLE IF NOT EXISTS recovery_reports (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  report TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add retry_count to execution_steps
ALTER TABLE execution_steps ADD COLUMN IF NOT EXISTS retry_count INTEGER DEFAULT 0;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_recovery_reports_run ON recovery_reports(run_id);
CREATE INDEX IF NOT EXISTS idx_recovery_reports_user ON recovery_reports(user_id);

-- RLS Policies
ALTER TABLE recovery_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own recovery reports"
  ON recovery_reports FOR SELECT
  USING (auth.uid()::text = user_id);
