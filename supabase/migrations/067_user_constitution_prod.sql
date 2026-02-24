-- PHASE 5: Production-Grade User Constitution
-- Enhanced tables for violation tracking and rollback

-- User Rule Violations (for tracking violations and rollbacks)
CREATE TABLE IF NOT EXISTS user_rule_violations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rule_id UUID NOT NULL REFERENCES user_rules(id) ON DELETE CASCADE,
  rule_text TEXT NOT NULL,
  violation_type TEXT NOT NULL CHECK (violation_type IN ('execution', 'content', 'tone', 'safety')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  context TEXT NOT NULL,
  rollback_performed BOOLEAN NOT NULL DEFAULT false,
  apology_message TEXT NOT NULL,
  fix_confirmation TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_rule_violations_user ON user_rule_violations(user_id);
CREATE INDEX idx_rule_violations_rule ON user_rule_violations(rule_id);
CREATE INDEX idx_rule_violations_severity ON user_rule_violations(severity);
CREATE INDEX idx_rule_violations_detected ON user_rule_violations(detected_at DESC);

-- RLS Policies
ALTER TABLE user_rule_violations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own rule violations"
  ON user_rule_violations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert rule violations"
  ON user_rule_violations FOR INSERT
  WITH CHECK (true); -- System can insert for any user

CREATE POLICY "Users can update their own rule violations"
  ON user_rule_violations FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
