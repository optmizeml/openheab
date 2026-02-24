-- User Autonomy Preferences
-- PHASE 6: Autonomy Modes

CREATE TABLE IF NOT EXISTS user_autonomy_preferences (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  autonomy_mode TEXT NOT NULL DEFAULT 'advise' CHECK (autonomy_mode IN ('advise', 'prepare', 'execute_with_me', 'execute_for_me')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_autonomy_preferences_user_id ON user_autonomy_preferences(user_id);
CREATE INDEX IF NOT EXISTS idx_user_autonomy_preferences_updated_at ON user_autonomy_preferences(updated_at);

-- RLS Policies
ALTER TABLE user_autonomy_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own autonomy preferences"
  ON user_autonomy_preferences FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own autonomy preferences"
  ON user_autonomy_preferences FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own autonomy preferences"
  ON user_autonomy_preferences FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_user_autonomy_preferences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_user_autonomy_preferences_updated_at ON user_autonomy_preferences;
CREATE TRIGGER update_user_autonomy_preferences_updated_at
  BEFORE UPDATE ON user_autonomy_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_user_autonomy_preferences_updated_at();

COMMENT ON TABLE user_autonomy_preferences IS 'Stores user autonomy mode preferences (advise, prepare, execute_with_me, execute_for_me)';
