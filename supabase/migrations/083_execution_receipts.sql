-- PHASE A3: Execution Receipts Table
-- Stores receipts for each execution step for better tracking and proof

CREATE TABLE IF NOT EXISTS execution_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES execution_runs(id) ON DELETE CASCADE,
  step_id TEXT NOT NULL,
  capability TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  proof JSONB,
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_execution_receipts_goal_id ON execution_receipts(goal_id);
CREATE INDEX IF NOT EXISTS idx_execution_receipts_run_id ON execution_receipts(run_id);
CREATE INDEX IF NOT EXISTS idx_execution_receipts_step_id ON execution_receipts(step_id);
CREATE INDEX IF NOT EXISTS idx_execution_receipts_created_at ON execution_receipts(created_at DESC);

-- RLS policies
ALTER TABLE execution_receipts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own execution receipts"
  ON execution_receipts
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM goals
      WHERE goals.id = execution_receipts.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "System can insert execution receipts"
  ON execution_receipts
  FOR INSERT
  WITH CHECK (true);
