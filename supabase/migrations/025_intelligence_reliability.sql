-- Intelligence Reliability Tables
-- Stores user calibration, learned rules, and feedback

-- User Calibration
CREATE TABLE IF NOT EXISTS user_calibration (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  acceptance_rate NUMERIC(3, 2) DEFAULT 0.8,
  correction_rate NUMERIC(3, 2) DEFAULT 0.1,
  intent_correction_rate NUMERIC(3, 2) DEFAULT 0.05,
  preferred_verbosity TEXT DEFAULT 'medium' CHECK (preferred_verbosity IN ('concise', 'medium', 'detailed')),
  preferred_initiative TEXT DEFAULT 'balanced' CHECK (preferred_initiative IN ('conservative', 'balanced', 'proactive')),
  clarification_threshold NUMERIC(3, 2) DEFAULT 0.75,
  inference_threshold NUMERIC(3, 2) DEFAULT 0.7,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Learned Rules (from error learning)
CREATE TABLE IF NOT EXISTS learned_rules (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES auth.users(id) ON DELETE CASCADE,
  error_type TEXT NOT NULL,
  trigger_pattern TEXT NOT NULL,
  correction TEXT,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('routing', 'inference', 'quality', 'clarification')),
  rule_condition TEXT NOT NULL,
  rule_action TEXT NOT NULL,
  domain TEXT,
  applied BOOLEAN DEFAULT false,
  success_rate NUMERIC(3, 2) DEFAULT 0.5,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Feedback
CREATE TABLE IF NOT EXISTS user_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT REFERENCES auth.users(id) ON DELETE CASCADE,
  run_id TEXT,
  message TEXT NOT NULL,
  response TEXT NOT NULL,
  rating TEXT NOT NULL CHECK (rating IN ('positive', 'negative')),
  feedback_text TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add confidence score to conversation_turns (if not exists)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'conversation_turns' AND column_name = 'confidence_score'
  ) THEN
    ALTER TABLE conversation_turns 
    ADD COLUMN confidence_score NUMERIC(3, 2),
    ADD COLUMN confidence_level TEXT,
    ADD COLUMN confidence_breakdown JSONB;
  END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_learned_rules_user_id ON learned_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_learned_rules_applied ON learned_rules(applied, success_rate);
CREATE INDEX IF NOT EXISTS idx_user_feedback_user_id ON user_feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_created_at ON user_feedback(created_at);
