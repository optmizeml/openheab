-- PHASE D: Confidence Dial
-- Store user confidence level preferences

CREATE TABLE IF NOT EXISTS user_confidence_dial (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  level TEXT NOT NULL CHECK (level IN ('conservative', 'standard', 'aggressive')) DEFAULT 'standard',
  inferred BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_confidence_dial_user_id ON user_confidence_dial(user_id);

-- RLS
ALTER TABLE user_confidence_dial ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own confidence dial"
  ON user_confidence_dial FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own confidence dial"
  ON user_confidence_dial FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own confidence dial"
  ON user_confidence_dial FOR UPDATE
  USING (auth.uid() = user_id);
