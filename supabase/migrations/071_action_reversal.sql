-- PHASE C: Action Reversal & Mitigation Engine
-- Store action reversibility and reversal attempts

CREATE TABLE IF NOT EXISTS action_reversals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  step_id TEXT NOT NULL,
  reversibility TEXT NOT NULL CHECK (reversibility IN ('reversible', 'irreversible', 'partially_reversible')),
  reversal_instructions JSONB,
  mitigation_plan JSONB,
  proof_of_rollback JSONB,
  reversed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS execution_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  step_id TEXT NOT NULL,
  description TEXT NOT NULL,
  required_capabilities JSONB NOT NULL,
  execution_mode TEXT NOT NULL,
  proof JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_action_reversals_user_id ON action_reversals(user_id);
CREATE INDEX IF NOT EXISTS idx_action_reversals_action_id ON action_reversals(action_id);
CREATE INDEX IF NOT EXISTS idx_action_reversals_reversibility ON action_reversals(reversibility);
CREATE INDEX IF NOT EXISTS idx_execution_actions_user_id ON execution_actions(user_id);
CREATE INDEX IF NOT EXISTS idx_execution_actions_step_id ON execution_actions(step_id);

-- RLS
ALTER TABLE action_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own action reversals"
  ON action_reversals FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own action reversals"
  ON action_reversals FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own action reversals"
  ON action_reversals FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own execution actions"
  ON execution_actions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own execution actions"
  ON execution_actions FOR INSERT
  WITH CHECK (auth.uid() = user_id);
