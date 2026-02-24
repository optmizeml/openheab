-- User Plans and Execution Caps
-- Enforces plan-based limits on execution

-- User Plans table
CREATE TABLE IF NOT EXISTS public.user_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE UNIQUE,
  plan_tier TEXT NOT NULL DEFAULT 'FREE' CHECK (plan_tier IN ('FREE', 'PRO', 'ELITE')),
  daily_email_cap INTEGER NOT NULL DEFAULT 10, -- FREE: 10, PRO: 100, ELITE: 1000
  daily_exec_cap INTEGER NOT NULL DEFAULT 5, -- FREE: 5, PRO: 50, ELITE: 500
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_plans_user_id ON public.user_plans(user_id);
CREATE INDEX idx_user_plans_tier ON public.user_plans(plan_tier);

-- Enable RLS
ALTER TABLE public.user_plans ENABLE ROW LEVEL SECURITY;

-- Users can view their own plan
CREATE POLICY "Users can view own plan" ON public.user_plans
  FOR SELECT USING (auth.uid() = user_id);

-- Users can update their own plan (for admin/system updates)
CREATE POLICY "Users can update own plan" ON public.user_plans
  FOR UPDATE USING (auth.uid() = user_id);

-- Daily execution tracking table
CREATE TABLE IF NOT EXISTS public.daily_execution_counts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  execution_date DATE NOT NULL DEFAULT CURRENT_DATE,
  email_count INTEGER NOT NULL DEFAULT 0,
  exec_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, execution_date)
);

CREATE INDEX idx_daily_execution_counts_user_date ON public.daily_execution_counts(user_id, execution_date);
CREATE INDEX idx_daily_execution_counts_date ON public.daily_execution_counts(execution_date);

-- Enable RLS
ALTER TABLE public.daily_execution_counts ENABLE ROW LEVEL SECURITY;

-- Users can view their own execution counts
CREATE POLICY "Users can view own execution counts" ON public.daily_execution_counts
  FOR SELECT USING (auth.uid() = user_id);

-- Function to get or create user plan (defaults to FREE)
CREATE OR REPLACE FUNCTION public.get_user_plan(p_user_id UUID)
RETURNS TABLE (
  plan_tier TEXT,
  daily_email_cap INTEGER,
  daily_exec_cap INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(up.plan_tier, 'FREE')::TEXT,
    COALESCE(up.daily_email_cap, 
      CASE 
        WHEN up.plan_tier = 'PRO' THEN 100
        WHEN up.plan_tier = 'ELITE' THEN 1000
        ELSE 10
      END
    )::INTEGER,
    COALESCE(up.daily_exec_cap,
      CASE 
        WHEN up.plan_tier = 'PRO' THEN 50
        WHEN up.plan_tier = 'ELITE' THEN 500
        ELSE 5
      END
    )::INTEGER
  FROM public.user_plans up
  WHERE up.user_id = p_user_id
  
  UNION ALL
  
  SELECT 
    'FREE'::TEXT,
    10::INTEGER,
    5::INTEGER
  WHERE NOT EXISTS (
    SELECT 1 FROM public.user_plans WHERE user_id = p_user_id
  )
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get or create daily execution count
CREATE OR REPLACE FUNCTION public.get_daily_execution_count(p_user_id UUID, p_date DATE DEFAULT CURRENT_DATE)
RETURNS TABLE (
  email_count INTEGER,
  exec_count INTEGER
) AS $$
BEGIN
  -- Insert or update daily count
  INSERT INTO public.daily_execution_counts (user_id, execution_date, email_count, exec_count)
  VALUES (p_user_id, p_date, 0, 0)
  ON CONFLICT (user_id, execution_date)
  DO UPDATE SET updated_at = NOW()
  RETURNING email_count, exec_count INTO email_count, exec_count;
  
  -- Return the count
  RETURN QUERY
  SELECT 
    dec.email_count,
    dec.exec_count
  FROM public.daily_execution_counts dec
  WHERE dec.user_id = p_user_id AND dec.execution_date = p_date;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to increment email count
CREATE OR REPLACE FUNCTION public.increment_email_count(p_user_id UUID, p_date DATE DEFAULT CURRENT_DATE)
RETURNS INTEGER AS $$
DECLARE
  new_count INTEGER;
BEGIN
  INSERT INTO public.daily_execution_counts (user_id, execution_date, email_count, exec_count)
  VALUES (p_user_id, p_date, 1, 0)
  ON CONFLICT (user_id, execution_date)
  DO UPDATE SET 
    email_count = daily_execution_counts.email_count + 1,
    updated_at = NOW()
  RETURNING email_count INTO new_count;
  
  RETURN new_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to increment exec count
CREATE OR REPLACE FUNCTION public.increment_exec_count(p_user_id UUID, p_date DATE DEFAULT CURRENT_DATE)
RETURNS INTEGER AS $$
DECLARE
  new_count INTEGER;
BEGIN
  INSERT INTO public.daily_execution_counts (user_id, execution_date, email_count, exec_count)
  VALUES (p_user_id, p_date, 0, 1)
  ON CONFLICT (user_id, execution_date)
  DO UPDATE SET 
    exec_count = daily_execution_counts.exec_count + 1,
    updated_at = NOW()
  RETURNING exec_count INTO new_count;
  
  RETURN new_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add new event kinds for plan caps
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN (
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed',
    'deliverable_created',
    'upgrade_required', 'rate_limited', 'cap_reached'
  ));
