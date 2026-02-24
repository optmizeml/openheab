-- Cost Ledger Tables
-- PHASE 15: Model Router + Cost Intelligence

-- Cost Ledger
CREATE TABLE IF NOT EXISTS cost_ledger (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  cost NUMERIC(10, 2) NOT NULL, -- in cents
  run_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Preferences (for budget policy and model preference)
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_policy TEXT DEFAULT 'moderate' CHECK (budget_policy IN ('strict', 'moderate', 'unlimited')),
  model_preference TEXT DEFAULT 'balanced' CHECK (model_preference IN ('fast', 'balanced', 'max_quality')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_cost_ledger_user_id ON cost_ledger(user_id);
CREATE INDEX IF NOT EXISTS idx_cost_ledger_created_at ON cost_ledger(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cost_ledger_run_id ON cost_ledger(run_id);
CREATE INDEX IF NOT EXISTS idx_cost_ledger_model ON cost_ledger(model);

-- RLS Policies
ALTER TABLE cost_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own cost ledger"
  ON cost_ledger FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "System can insert cost ledger entries"
  ON cost_ledger FOR INSERT
  WITH CHECK (true); -- System inserts

CREATE POLICY "Users can view their own preferences"
  ON user_preferences FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own preferences"
  ON user_preferences FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own preferences"
  ON user_preferences FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_user_preferences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_user_preferences_updated_at ON user_preferences;
CREATE TRIGGER update_user_preferences_updated_at
  BEFORE UPDATE ON user_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_user_preferences_updated_at();

COMMENT ON TABLE cost_ledger IS 'Tracks all LLM usage costs per user for budget management';
COMMENT ON TABLE user_preferences IS 'User preferences for budget policy and model selection';
