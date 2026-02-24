-- Credits Ledger Migration
-- PHASE 6: Credits-based billing system

CREATE TABLE IF NOT EXISTS credits_ledger (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL, -- Positive = credit, negative = debit
  reason TEXT NOT NULL, -- 'monthly_allocation', 'referral_reward', 'action_executed', etc.
  reference_id TEXT, -- Goal ID, run ID, referral ID, etc.
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_credits_ledger_user_id ON credits_ledger(user_id);
CREATE INDEX IF NOT EXISTS idx_credits_ledger_created_at ON credits_ledger(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credits_ledger_reference_id ON credits_ledger(reference_id);

-- RLS Policies
ALTER TABLE credits_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own credits"
  ON credits_ledger FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert credits"
  ON credits_ledger FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Function to initialize monthly credits
CREATE OR REPLACE FUNCTION initialize_monthly_credits()
RETURNS void AS $$
DECLARE
  user_record RECORD;
  plan_tier TEXT;
  monthly_credits INTEGER;
BEGIN
  FOR user_record IN 
    SELECT DISTINCT user_id 
    FROM credits_ledger
    WHERE created_at < date_trunc('month', NOW())
  LOOP
    -- Get user's plan tier
    SELECT plan_id INTO plan_tier
    FROM user_subscriptions
    WHERE user_id = user_record.user_id
    LIMIT 1;

    -- Default to FREE if no subscription
    IF plan_tier IS NULL THEN
      plan_tier := 'free';
    END IF;

    -- Calculate monthly credits
    CASE plan_tier
      WHEN 'free' THEN monthly_credits := 100;
      WHEN 'pro' THEN monthly_credits := 1000;
      WHEN 'elite' THEN monthly_credits := 10000;
      ELSE monthly_credits := 100;
    END CASE;

    -- Add monthly credits
    INSERT INTO credits_ledger (user_id, amount, reason, created_at)
    VALUES (user_record.user_id, monthly_credits, 'monthly_allocation', NOW());
  END LOOP;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE credits_ledger IS 'Credits ledger for billing based on ownership, not usage';
