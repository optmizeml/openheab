-- EXECUTIONOS — MONETIZATION LAYER
-- Entitlements first, checkout second

-- Subscriptions: User subscription status
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'cancelled', 'trialing')),
  plan_id TEXT NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  grace_period_ends_at TIMESTAMPTZ, -- For past_due grace period
  provider_subscription_id TEXT, -- Stripe subscription ID
  provider_customer_id TEXT, -- Stripe customer ID
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_subscriptions_provider_subscription_id ON subscriptions(provider_subscription_id);

-- Entitlements: Feature permissions per user
CREATE TABLE IF NOT EXISTS entitlements (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feature TEXT NOT NULL CHECK (feature IN ('execution', 'monitors', 'responsibilities', 'priority_execution', 'history_access')),
  allowed BOOLEAN NOT NULL DEFAULT false,
  limit_value INTEGER, -- Optional limit (e.g., 100 executions/month)
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, feature)
);

CREATE INDEX idx_entitlements_user_id ON entitlements(user_id);
CREATE INDEX idx_entitlements_feature ON entitlements(feature);
CREATE INDEX idx_entitlements_allowed ON entitlements(allowed);

-- RLS Policies
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE entitlements ENABLE ROW LEVEL SECURITY;

-- Users can view their own subscriptions
CREATE POLICY "Users can view own subscriptions"
  ON subscriptions FOR SELECT
  USING (auth.uid() = user_id);

-- System can manage subscriptions (for webhooks)
CREATE POLICY "System can manage subscriptions"
  ON subscriptions FOR ALL
  USING (true);

-- Users can view their own entitlements
CREATE POLICY "Users can view own entitlements"
  ON entitlements FOR SELECT
  USING (auth.uid() = user_id);

-- System can manage entitlements
CREATE POLICY "System can manage entitlements"
  ON entitlements FOR ALL
  USING (true);

-- Default entitlements function: Set default entitlements for new users
CREATE OR REPLACE FUNCTION set_default_entitlements()
RETURNS TRIGGER AS $$
BEGIN
  -- Free tier defaults
  INSERT INTO entitlements (user_id, feature, allowed, limit_value)
  VALUES
    (NEW.id, 'execution', true, 10),
    (NEW.id, 'monitors', true, 3),
    (NEW.id, 'responsibilities', true, 5),
    (NEW.id, 'priority_execution', false, NULL),
    (NEW.id, 'history_access', true, NULL)
  ON CONFLICT (user_id, feature) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to set default entitlements on user creation
DROP TRIGGER IF EXISTS trigger_set_default_entitlements ON auth.users;
CREATE TRIGGER trigger_set_default_entitlements
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION set_default_entitlements();
