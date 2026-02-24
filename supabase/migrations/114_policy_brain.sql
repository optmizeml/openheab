/**
 * POLICY BRAIN (DECISION AUTHORITY LAYER)
 * 
 * Users define preferences once. ExecutionOS makes consistent decisions forever.
 */

-- UserPolicy: User-defined decision rules
CREATE TABLE IF NOT EXISTS user_policies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('subscriptions', 'refunds', 'invoices', 'payments', 'accounts', 'communication')),
  action_rule TEXT NOT NULL DEFAULT 'ask' CHECK (action_rule IN ('auto', 'ask', 'never')),
  max_amount DECIMAL(10, 2), -- Maximum amount for auto-execution
  confidence_threshold TEXT NOT NULL DEFAULT 'very_likely' CHECK (confidence_threshold IN ('certain', 'very_likely', 'needs_review')),
  time_buffer_days INTEGER DEFAULT 0, -- Days to wait before auto-executing
  escalation_preference TEXT NOT NULL DEFAULT 'notify' CHECK (escalation_preference IN ('retry', 'notify', 'stop')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, category)
);

CREATE INDEX IF NOT EXISTS idx_user_policies_user_id ON user_policies(user_id);
CREATE INDEX IF NOT EXISTS idx_user_policies_category ON user_policies(category);

-- RLS Policies
ALTER TABLE user_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own policies"
  ON user_policies FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own policies"
  ON user_policies FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own policies"
  ON user_policies FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own policies"
  ON user_policies FOR DELETE
  USING (auth.uid() = user_id);

-- DecisionException: User corrections to prevent repeating mistakes
CREATE TABLE IF NOT EXISTS decision_exceptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('subscriptions', 'refunds', 'invoices', 'payments', 'accounts', 'communication')),
  override_action TEXT NOT NULL CHECK (override_action IN ('auto', 'ask', 'never')),
  reason TEXT, -- Why user overrode
  action_record_id TEXT REFERENCES action_records(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain, category)
);

CREATE INDEX IF NOT EXISTS idx_decision_exceptions_user_id ON decision_exceptions(user_id);
CREATE INDEX IF NOT EXISTS idx_decision_exceptions_domain_category ON decision_exceptions(domain, category);

-- RLS Policies
ALTER TABLE decision_exceptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own exceptions"
  ON decision_exceptions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own exceptions"
  ON decision_exceptions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own exceptions"
  ON decision_exceptions FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own exceptions"
  ON decision_exceptions FOR DELETE
  USING (auth.uid() = user_id);

-- PolicyLearning: Track approvals to suggest policy updates
CREATE TABLE IF NOT EXISTS policy_learning (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('subscriptions', 'refunds', 'invoices', 'payments', 'accounts', 'communication')),
  action_type TEXT NOT NULL,
  approved_count INTEGER NOT NULL DEFAULT 0,
  total_asked_count INTEGER NOT NULL DEFAULT 0,
  last_approved_at TIMESTAMPTZ,
  suggestion_shown_at TIMESTAMPTZ,
  suggestion_accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, category, action_type)
);

CREATE INDEX IF NOT EXISTS idx_policy_learning_user_id ON policy_learning(user_id);
CREATE INDEX IF NOT EXISTS idx_policy_learning_category ON policy_learning(category);

-- RLS Policies
ALTER TABLE policy_learning ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own policy learning"
  ON policy_learning FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert policy learning"
  ON policy_learning FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update policy learning"
  ON policy_learning FOR UPDATE
  USING (true);

-- Trigger to update updated_at for user_policies
CREATE OR REPLACE FUNCTION update_user_policies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_user_policies_updated_at
  BEFORE UPDATE ON user_policies
  FOR EACH ROW
  EXECUTE FUNCTION update_user_policies_updated_at();

-- Trigger to update updated_at for policy_learning
CREATE OR REPLACE FUNCTION update_policy_learning_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_policy_learning_updated_at
  BEFORE UPDATE ON policy_learning
  FOR EACH ROW
  EXECUTE FUNCTION update_policy_learning_updated_at();

-- Default policies for new users (inserted via application logic, not trigger)
