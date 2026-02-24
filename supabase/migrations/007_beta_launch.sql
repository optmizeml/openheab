-- Beta Launch: Subscriptions, Onboarding, and First Win Tracking

-- Subscription Plans and User Subscriptions
CREATE TABLE IF NOT EXISTS public.subscription_plans (
  id TEXT PRIMARY KEY, -- 'free', 'pro'
  name TEXT NOT NULL,
  description TEXT,
  max_orchestrator_runs_per_day INTEGER DEFAULT 1,
  max_actions_per_run INTEGER DEFAULT 10,
  max_external_sends_per_run INTEGER DEFAULT 3,
  autopilot_mode_allowed TEXT[], -- ['safe_autopilot', 'full_autopilot']
  stripe_price_id TEXT, -- Stripe Price ID for checkout
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert default plans
INSERT INTO public.subscription_plans (id, name, description, max_orchestrator_runs_per_day, max_actions_per_run, max_external_sends_per_run, autopilot_mode_allowed, stripe_price_id)
VALUES 
  ('free', 'Free', 'Perfect for getting started', 1, 10, 3, ARRAY['safe_autopilot'], NULL),
  ('pro', 'Pro', 'Unlimited automation', NULL, 25, 10, ARRAY['safe_autopilot', 'full_autopilot'], NULL)
ON CONFLICT (id) DO NOTHING;

-- User Subscriptions
CREATE TABLE IF NOT EXISTS public.user_subscriptions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES public.subscription_plans(id),
  stripe_customer_id TEXT, -- Stripe customer ID
  stripe_subscription_id TEXT, -- Stripe subscription ID
  status TEXT DEFAULT 'active', -- 'active', 'canceled', 'past_due', 'trialing'
  current_period_start TIMESTAMP WITH TIME ZONE,
  current_period_end TIMESTAMP WITH TIME ZONE,
  cancel_at_period_end BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_subscriptions_stripe_customer 
  ON public.user_subscriptions(stripe_customer_id);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_stripe_subscription 
  ON public.user_subscriptions(stripe_subscription_id);

-- Onboarding First Win Tracking
ALTER TABLE public.identity_profiles
  ADD COLUMN IF NOT EXISTS first_win_completed BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS first_win_feedback JSONB, -- { was_helpful: boolean, note: string, completed_at: timestamp }
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMP WITH TIME ZONE;

-- Beta Invite Codes
CREATE TABLE IF NOT EXISTS public.beta_invite_codes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  code TEXT NOT NULL UNIQUE,
  created_by UUID REFERENCES public.users(id),
  used_by UUID REFERENCES public.users(id),
  used_at TIMESTAMP WITH TIME ZONE,
  max_uses INTEGER DEFAULT 1, -- Allow single use by default
  current_uses INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX IF NOT EXISTS idx_beta_invite_codes_code 
  ON public.beta_invite_codes(code);
CREATE INDEX IF NOT EXISTS idx_beta_invite_codes_used_by 
  ON public.beta_invite_codes(used_by);

-- Orchestrator Run Tracking (for limits)
CREATE TABLE IF NOT EXISTS public.orchestrator_run_tracking (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  run_date DATE NOT NULL DEFAULT CURRENT_DATE,
  runs_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, run_date)
);

CREATE INDEX IF NOT EXISTS idx_orchestrator_run_tracking_user_date 
  ON public.orchestrator_run_tracking(user_id, run_date DESC);

-- Function to increment orchestrator run count (for idempotency)
CREATE OR REPLACE FUNCTION increment_orchestrator_run_count(p_user_id UUID, p_run_date DATE)
RETURNS void AS $$
BEGIN
  INSERT INTO public.orchestrator_run_tracking (user_id, run_date, runs_count)
  VALUES (p_user_id, p_run_date, 1)
  ON CONFLICT (user_id, run_date)
  DO UPDATE SET runs_count = orchestrator_run_tracking.runs_count + 1, updated_at = NOW();
END;
$$ LANGUAGE plpgsql;

-- RLS Policies
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.beta_invite_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orchestrator_run_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own subscription" ON public.user_subscriptions
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view plans" ON public.subscription_plans
  FOR SELECT USING (true); -- Public read access for plans

CREATE POLICY "Users can view own run tracking" ON public.orchestrator_run_tracking
  FOR ALL USING (auth.uid() = user_id);
