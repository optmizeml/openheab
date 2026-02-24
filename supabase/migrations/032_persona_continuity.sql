-- Persona Continuity Layer
-- PHASE A: Cognitive Parity (ChatGPT++)

CREATE TABLE IF NOT EXISTS persona_preferences (
  user_id TEXT PRIMARY KEY,
  tone TEXT CHECK (tone IN ('professional', 'casual', 'friendly', 'formal', 'conversational')),
  verbosity TEXT CHECK (verbosity IN ('concise', 'normal', 'detailed')),
  style TEXT CHECK (style IN ('direct', 'narrative', 'analytical', 'creative')),
  preferences JSONB DEFAULT '{}',
  domain_preferences JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT fk_persona_preferences_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_persona_preferences_user_id ON persona_preferences(user_id);
CREATE INDEX IF NOT EXISTS idx_persona_preferences_updated_at ON persona_preferences(updated_at);

-- RLS Policies
ALTER TABLE persona_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own persona preferences"
  ON persona_preferences FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own persona preferences"
  ON persona_preferences FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own persona preferences"
  ON persona_preferences FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

COMMENT ON TABLE persona_preferences IS 'Stores user persona preferences (tone, style, verbosity) for continuity across conversations';
