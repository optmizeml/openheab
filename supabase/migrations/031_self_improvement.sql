-- Self-Improvement Loop Tables
-- Supports user feedback, error learning, and rule generation

-- User feedback table
CREATE TABLE IF NOT EXISTS user_feedback (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  feedback TEXT NOT NULL CHECK (feedback IN ('positive', 'negative')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT fk_user_feedback_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_feedback_user_id ON user_feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_message_id ON user_feedback(message_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_created_at ON user_feedback(created_at);

-- Learned rules table
CREATE TABLE IF NOT EXISTS learned_rules (
  id TEXT PRIMARY KEY,
  user_id TEXT, -- NULL = global rule, TEXT = user-specific rule
  pattern TEXT NOT NULL, -- Pattern to match (e.g., "contains 'send' and mode is THINK")
  correction TEXT NOT NULL, -- What to do instead (e.g., "route to EXECUTE")
  error_type TEXT NOT NULL, -- Type of error this fixes
  confidence NUMERIC NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_applied_at TIMESTAMPTZ,
  application_count INTEGER NOT NULL DEFAULT 0,
  
  CONSTRAINT fk_learned_rules_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_learned_rules_user_id ON learned_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_learned_rules_error_type ON learned_rules(error_type);
CREATE INDEX IF NOT EXISTS idx_learned_rules_confidence ON learned_rules(confidence DESC);
CREATE INDEX IF NOT EXISTS idx_learned_rules_created_at ON learned_rules(created_at);

-- Error classification table
CREATE TABLE IF NOT EXISTS error_classifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  error_type TEXT NOT NULL,
  error_message TEXT NOT NULL,
  context JSONB, -- Additional context about the error
  classification TEXT, -- How the error was classified
  learned_rule_id TEXT, -- Rule generated from this error (if any)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT fk_error_classifications_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT fk_error_classifications_rule FOREIGN KEY (learned_rule_id) REFERENCES learned_rules(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_error_classifications_user_id ON error_classifications(user_id);
CREATE INDEX IF NOT EXISTS idx_error_classifications_error_type ON error_classifications(error_type);
CREATE INDEX IF NOT EXISTS idx_error_classifications_created_at ON error_classifications(created_at);

-- RLS Policies
ALTER TABLE user_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE learned_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE error_classifications ENABLE ROW LEVEL SECURITY;

-- User feedback policies
CREATE POLICY "Users can view their own feedback"
  ON user_feedback FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own feedback"
  ON user_feedback FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Learned rules policies
CREATE POLICY "Users can view global rules and their own rules"
  ON learned_rules FOR SELECT
  USING (user_id IS NULL OR auth.uid()::text = user_id);

CREATE POLICY "System can insert rules"
  ON learned_rules FOR INSERT
  WITH CHECK (true); -- System can create rules

CREATE POLICY "System can update rules"
  ON learned_rules FOR UPDATE
  USING (true); -- System can update rules

-- Error classifications policies
CREATE POLICY "Users can view their own error classifications"
  ON error_classifications FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "System can insert error classifications"
  ON error_classifications FOR INSERT
  WITH CHECK (true); -- System can log errors

-- Comments
COMMENT ON TABLE user_feedback IS 'Stores user feedback (positive/negative) for messages';
COMMENT ON TABLE learned_rules IS 'Stores learned rules from errors and feedback';
COMMENT ON TABLE error_classifications IS 'Stores classified errors for learning';
