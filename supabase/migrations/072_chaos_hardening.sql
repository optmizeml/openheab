-- PHASE H: Real-World Chaos Hardening
-- Store execution states and snapshots for recovery

CREATE TABLE IF NOT EXISTS execution_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  execution_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'paused', 'completed', 'failed', 'cancelled')),
  current_step TEXT,
  completed_steps JSONB DEFAULT '[]'::jsonb,
  failed_steps JSONB DEFAULT '[]'::jsonb,
  state_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS execution_state_snapshots (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  execution_id TEXT NOT NULL,
  state_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_execution_states_user_id ON execution_states(user_id);
CREATE INDEX IF NOT EXISTS idx_execution_states_execution_id ON execution_states(execution_id);
CREATE INDEX IF NOT EXISTS idx_execution_states_status ON execution_states(status);
CREATE INDEX IF NOT EXISTS idx_execution_state_snapshots_user_id ON execution_state_snapshots(user_id);
CREATE INDEX IF NOT EXISTS idx_execution_state_snapshots_execution_id ON execution_state_snapshots(execution_id);

-- Add idempotency key to execution_actions
ALTER TABLE execution_actions ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE INDEX IF NOT EXISTS idx_execution_actions_idempotency_key ON execution_actions(idempotency_key);

-- RLS
ALTER TABLE execution_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_state_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own execution states"
  ON execution_states FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own execution states"
  ON execution_states FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own execution states"
  ON execution_states FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own execution state snapshots"
  ON execution_state_snapshots FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own execution state snapshots"
  ON execution_state_snapshots FOR INSERT
  WITH CHECK (auth.uid() = user_id);
