-- Correction Rules
-- PHASE 7: Correction Learning

CREATE TABLE IF NOT EXISTS correction_rules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  incorrect_assumption TEXT NOT NULL,
  correction TEXT NOT NULL,
  trigger_pattern TEXT NOT NULL,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('routing', 'inference', 'quality', 'clarification', 'mode', 'domain')),
  rule_condition TEXT NOT NULL,
  rule_action TEXT NOT NULL,
  domain TEXT,
  confidence NUMERIC(3, 2) DEFAULT 0.7 CHECK (confidence >= 0 AND confidence <= 1),
  applied_count INTEGER DEFAULT 0,
  success_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_correction_rules_user_id ON correction_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_correction_rules_confidence ON correction_rules(confidence);
CREATE INDEX IF NOT EXISTS idx_correction_rules_trigger_pattern ON correction_rules(trigger_pattern);
CREATE INDEX IF NOT EXISTS idx_correction_rules_rule_type ON correction_rules(rule_type);

-- RLS Policies
ALTER TABLE correction_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own correction rules"
  ON correction_rules FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own correction rules"
  ON correction_rules FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own correction rules"
  ON correction_rules FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_correction_rules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_correction_rules_updated_at ON correction_rules;
CREATE TRIGGER update_correction_rules_updated_at
  BEFORE UPDATE ON correction_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_correction_rules_updated_at();

COMMENT ON TABLE correction_rules IS 'Stores correction rules learned from user corrections to prevent repeating mistakes';
