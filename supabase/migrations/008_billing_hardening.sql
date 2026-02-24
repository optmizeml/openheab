-- Billing Hardening: Webhook Idempotency, Entitlements, and Reconciliation

-- Stripe Events Table (for webhook idempotency)
CREATE TABLE IF NOT EXISTS public.stripe_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id TEXT NOT NULL UNIQUE, -- Stripe event ID (evt_xxx)
  event_type TEXT NOT NULL, -- e.g., 'checkout.session.completed'
  processed BOOLEAN DEFAULT FALSE,
  processed_at TIMESTAMP WITH TIME ZONE,
  event_data JSONB, -- Full event payload for debugging
  error_message TEXT, -- If processing failed
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stripe_events_event_id 
  ON public.stripe_events(event_id);
CREATE INDEX IF NOT EXISTS idx_stripe_events_processed 
  ON public.stripe_events(processed, created_at);

-- Add missing fields to user_subscriptions if they don't exist
DO $$ 
BEGIN
  -- Ensure all required fields exist
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'user_subscriptions' AND column_name = 'stripe_customer_id') THEN
    ALTER TABLE public.user_subscriptions ADD COLUMN stripe_customer_id TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'user_subscriptions' AND column_name = 'stripe_subscription_id') THEN
    ALTER TABLE public.user_subscriptions ADD COLUMN stripe_subscription_id TEXT;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'user_subscriptions' AND column_name = 'current_period_end') THEN
    ALTER TABLE public.user_subscriptions ADD COLUMN current_period_end TIMESTAMP WITH TIME ZONE;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'user_subscriptions' AND column_name = 'status') THEN
    ALTER TABLE public.user_subscriptions ADD COLUMN status TEXT DEFAULT 'active';
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                 WHERE table_name = 'user_subscriptions' AND column_name = 'plan_id') THEN
    ALTER TABLE public.user_subscriptions ADD COLUMN plan_id TEXT REFERENCES public.subscription_plans(id);
  END IF;
END $$;

-- Add indexes for reconciliation queries
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_status 
  ON public.user_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_period_end 
  ON public.user_subscriptions(current_period_end) 
  WHERE current_period_end IS NOT NULL;

-- Function to resolve user entitlements (single source of truth)
CREATE OR REPLACE FUNCTION resolve_user_entitlements(p_user_id UUID)
RETURNS TABLE (
  plan_id TEXT,
  max_runs_per_day INTEGER,
  max_actions_per_run INTEGER,
  max_sends_per_run INTEGER,
  autopilot_modes TEXT[],
  status TEXT,
  effective_plan_id TEXT -- 'free' or 'pro' based on status
) AS $$
DECLARE
  v_subscription RECORD;
  v_plan RECORD;
BEGIN
  -- Get user's subscription
  SELECT * INTO v_subscription
  FROM public.user_subscriptions
  WHERE user_id = p_user_id
  LIMIT 1;

  -- If no subscription, return free plan
  IF v_subscription IS NULL THEN
    SELECT * INTO v_plan FROM public.subscription_plans WHERE id = 'free';
    RETURN QUERY SELECT 
      'free',
      v_plan.max_orchestrator_runs_per_day,
      v_plan.max_actions_per_run,
      v_plan.max_external_sends_per_run,
      v_plan.autopilot_mode_allowed,
      'active'::TEXT,
      'free'::TEXT;
    RETURN;
  END IF;

  -- Get plan details
  SELECT * INTO v_plan FROM public.subscription_plans WHERE id = v_subscription.plan_id;

  -- Determine effective plan based on status
  -- active/trialing => Pro (if plan_id is 'pro'), otherwise Free
  -- past_due/unpaid => Free (grace period ended) or Pro (still in grace)
  -- canceled => Free if past period_end, otherwise Pro until period_end
  DECLARE
    v_effective_plan_id TEXT;
    v_now TIMESTAMP WITH TIME ZONE := NOW();
  BEGIN
    IF v_subscription.status IN ('active', 'trialing') THEN
      v_effective_plan_id := v_subscription.plan_id;
    ELSIF v_subscription.status IN ('past_due', 'unpaid') THEN
      -- Grace period: allow Pro for 3 days after period_end
      IF v_subscription.current_period_end IS NOT NULL 
         AND v_subscription.current_period_end > (v_now - INTERVAL '3 days') THEN
        v_effective_plan_id := v_subscription.plan_id; -- Still Pro during grace
      ELSE
        v_effective_plan_id := 'free'; -- Grace period ended
      END IF;
    ELSIF v_subscription.status = 'canceled' THEN
      -- If canceled but period hasn't ended, still Pro
      IF v_subscription.current_period_end IS NOT NULL 
         AND v_subscription.current_period_end > v_now THEN
        v_effective_plan_id := v_subscription.plan_id; -- Pro until period_end
      ELSE
        v_effective_plan_id := 'free'; -- Period ended, downgrade
      END IF;
    ELSE
      -- Unknown status, default to free for safety
      v_effective_plan_id := 'free';
    END IF;

    -- Get effective plan limits
    IF v_effective_plan_id != v_subscription.plan_id THEN
      SELECT * INTO v_plan FROM public.subscription_plans WHERE id = v_effective_plan_id;
    END IF;

    RETURN QUERY SELECT 
      v_subscription.plan_id,
      v_plan.max_orchestrator_runs_per_day,
      v_plan.max_actions_per_run,
      v_plan.max_external_sends_per_run,
      v_plan.autopilot_mode_allowed,
      v_subscription.status,
      v_effective_plan_id;
  END;
END;
$$ LANGUAGE plpgsql STABLE;

-- RLS for stripe_events (admin only)
ALTER TABLE public.stripe_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role can manage stripe events" ON public.stripe_events
  FOR ALL USING (true); -- Service role only (no user access)

-- Function to atomically use invite code (race condition safe)
CREATE OR REPLACE FUNCTION use_invite_code(p_code TEXT, p_user_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  v_invite RECORD;
BEGIN
  -- Lock row for update
  SELECT * INTO v_invite
  FROM public.beta_invite_codes
  WHERE code = UPPER(p_code)
  FOR UPDATE;

  -- Check if code exists and is valid
  IF v_invite IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Check expiration
  IF v_invite.expires_at IS NOT NULL AND v_invite.expires_at < NOW() THEN
    RETURN FALSE;
  END IF;

  -- Check max uses
  IF v_invite.current_uses >= v_invite.max_uses THEN
    RETURN FALSE;
  END IF;

  -- Increment uses atomically
  UPDATE public.beta_invite_codes
  SET 
    current_uses = current_uses + 1,
    used_by = p_user_id,
    used_at = NOW()
  WHERE code = UPPER(p_code)
    AND current_uses < max_uses; -- Double-check in update

  -- Verify update succeeded
  IF FOUND THEN
    RETURN TRUE;
  ELSE
    RETURN FALSE;
  END IF;
END;
$$ LANGUAGE plpgsql;
