-- User Model Preferences
-- PHASE A1 — MULTI-MODEL ORCHESTRATION

-- Add model preference to user_preferences (if table exists)
DO $$
BEGIN
  -- Check if user_preferences table exists
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_preferences') THEN
    -- Add model_preference column if it doesn't exist
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'user_preferences' 
      AND column_name = 'model_preference'
    ) THEN
      ALTER TABLE user_preferences
      ADD COLUMN model_preference TEXT DEFAULT 'balanced' CHECK (model_preference IN ('fast', 'balanced', 'max_quality'));
    END IF;

    -- Add vendor_preference column if it doesn't exist
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'user_preferences' 
      AND column_name = 'vendor_preference'
    ) THEN
      ALTER TABLE user_preferences
      ADD COLUMN vendor_preference TEXT CHECK (vendor_preference IN ('openai', 'anthropic', 'google', 'local'));
    END IF;
  ELSE
    -- Create user_preferences table if it doesn't exist
    CREATE TABLE IF NOT EXISTS user_preferences (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      model_preference TEXT DEFAULT 'balanced' CHECK (model_preference IN ('fast', 'balanced', 'max_quality')),
      vendor_preference TEXT CHECK (vendor_preference IN ('openai', 'anthropic', 'google', 'local')),
      budget_policy TEXT DEFAULT 'moderate' CHECK (budget_policy IN ('strict', 'moderate', 'unlimited')),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON user_preferences(user_id);
    
    ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;

    CREATE POLICY "Users can view their own preferences"
      ON user_preferences FOR SELECT
      USING (auth.uid()::text = user_id);

    CREATE POLICY "Users can update their own preferences"
      ON user_preferences FOR UPDATE
      USING (auth.uid()::text = user_id);

    CREATE POLICY "Users can insert their own preferences"
      ON user_preferences FOR INSERT
      WITH CHECK (auth.uid()::text = user_id);
  END IF;
END $$;

COMMENT ON COLUMN user_preferences.model_preference IS 'User preference: fast, balanced, or max_quality';
COMMENT ON COLUMN user_preferences.vendor_preference IS 'Preferred vendor: openai, anthropic, google, or local';
