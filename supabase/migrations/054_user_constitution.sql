-- PHASE D: User Constitution Engine
-- Allows users to define absolute rules that override system behavior

CREATE TABLE IF NOT EXISTS user_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rule_text TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('execution', 'content', 'tone', 'safety', 'other')),
  priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium', 'low')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  version INTEGER NOT NULL DEFAULT 1,
  trigger_count INTEGER NOT NULL DEFAULT 0,
  last_triggered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Partial unique: one active rule per (user_id, rule_text)
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_rules_user_rule_text_enabled
  ON user_rules (user_id, rule_text) WHERE enabled = true;

CREATE INDEX IF NOT EXISTS idx_user_rules_user_id ON user_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_user_rules_enabled ON user_rules(enabled) WHERE enabled = true;
CREATE INDEX IF NOT EXISTS idx_user_rules_priority ON user_rules(priority);

-- RLS Policies
ALTER TABLE user_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own rules"
  ON user_rules FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own rules"
  ON user_rules FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own rules"
  ON user_rules FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own rules"
  ON user_rules FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_user_rules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_user_rules_updated_at
  BEFORE UPDATE ON user_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_user_rules_updated_at();
