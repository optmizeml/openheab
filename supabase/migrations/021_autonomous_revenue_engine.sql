-- Autonomous Revenue Engine: Business Intelligence & Strategy
-- Phase 1-2: Business Profiles, ICP Profiles, Acquisition Strategies

-- Business Profiles: Understand what the user is selling
CREATE TABLE IF NOT EXISTS public.business_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES public.goals(id) ON DELETE CASCADE,
  service_product TEXT NOT NULL, -- What is being sold
  price_range TEXT, -- e.g., "$100-$500", "$5k-$50k", "Enterprise"
  deal_size_min DECIMAL,
  deal_size_max DECIMAL,
  conversion_action TEXT NOT NULL, -- 'call', 'checkout', 'dm', 'form', 'manual'
  capacity INTEGER, -- How many clients can be handled right now
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_business_profiles_user_id ON public.business_profiles(user_id);
CREATE INDEX idx_business_profiles_goal_id ON public.business_profiles(goal_id);

-- ICP Profiles: Ideal Client Profile
CREATE TABLE IF NOT EXISTS public.icp_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES public.goals(id) ON DELETE CASCADE,
  business_profile_id UUID REFERENCES public.business_profiles(id) ON DELETE CASCADE,
  industry TEXT[],
  company_size TEXT, -- 'startup', 'small', 'medium', 'large', 'enterprise'
  roles TEXT[], -- e.g., ['CEO', 'CMO', 'Founder']
  geography TEXT[],
  pain_points TEXT[],
  budget_range TEXT,
  decision_maker_role TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_icp_profiles_user_id ON public.icp_profiles(user_id);
CREATE INDEX idx_icp_profiles_goal_id ON public.icp_profiles(goal_id);
CREATE INDEX idx_icp_profiles_business_profile_id ON public.icp_profiles(business_profile_id);

-- Acquisition Strategies: How to acquire clients
CREATE TABLE IF NOT EXISTS public.acquisition_strategies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  business_profile_id UUID REFERENCES public.business_profiles(id) ON DELETE CASCADE,
  strategy_type TEXT NOT NULL, -- 'outbound_heavy', 'social_dm', 'inbound_assist', 'mixed'
  primary_channel TEXT NOT NULL, -- 'email', 'linkedin', 'instagram', 'browser'
  channel_order TEXT[] NOT NULL, -- e.g., ['email', 'linkedin', 'instagram', 'browser']
  messaging_angle TEXT NOT NULL, -- 'direct_pitch', 'audit_value_first', 'case_study'
  cadence JSONB, -- Timing and frequency rules
  caps JSONB, -- Volume limits per channel
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_acquisition_strategies_goal_id ON public.acquisition_strategies(goal_id);

-- Lead Scoring: Quality over quantity
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS icp_score INTEGER DEFAULT 0, -- 0-100 match to ICP
  ADD COLUMN IF NOT EXISTS intent_score INTEGER DEFAULT 0, -- 0-100 intent signal
  ADD COLUMN IF NOT EXISTS quality_score INTEGER DEFAULT 0, -- Combined score
  ADD COLUMN IF NOT EXISTS qualified_for_outreach BOOLEAN DEFAULT FALSE;

CREATE INDEX idx_leads_quality_score ON public.leads(quality_score) WHERE qualified_for_outreach = TRUE;
CREATE INDEX idx_leads_icp_score ON public.leads(icp_score);

-- Pipeline Capacity Tracking
CREATE TABLE IF NOT EXISTS public.pipeline_capacity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  current_pipeline_size INTEGER DEFAULT 0,
  capacity_limit INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- 'active', 'paused', 'full'
  paused_at TIMESTAMPTZ,
  resumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_pipeline_capacity_goal_id ON public.pipeline_capacity(goal_id);
CREATE INDEX idx_pipeline_capacity_user_id ON public.pipeline_capacity(user_id);

-- Deal Stages: Track conversion
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS deal_stage TEXT DEFAULT 'new', -- 'new', 'contacted', 'replied', 'qualified', 'call_booked', 'deal_closed', 'disqualified'
  ADD COLUMN IF NOT EXISTS intent_classification TEXT, -- 'interested', 'maybe', 'no', 'unclear'
  ADD COLUMN IF NOT EXISTS deal_value DECIMAL,
  ADD COLUMN IF NOT EXISTS deal_closed_at TIMESTAMPTZ;

CREATE INDEX idx_leads_deal_stage ON public.leads(deal_stage);
CREATE INDEX idx_leads_intent_classification ON public.leads(intent_classification);

-- Escalation Tracking
CREATE TABLE IF NOT EXISTS public.escalation_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE,
  from_channel TEXT NOT NULL,
  to_channel TEXT NOT NULL,
  reason TEXT NOT NULL, -- e.g., 'no_reply_after_3_days', 'low_response_rate'
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_escalation_history_goal_id ON public.escalation_history(goal_id);
CREATE INDEX idx_escalation_history_lead_id ON public.escalation_history(lead_id);

-- Enable RLS
ALTER TABLE public.business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.icp_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.acquisition_strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_capacity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalation_history ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only access their own data
CREATE POLICY "Users can view own business profiles" ON public.business_profiles
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own business profiles" ON public.business_profiles
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view own ICP profiles" ON public.icp_profiles
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own ICP profiles" ON public.icp_profiles
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view own acquisition strategies" ON public.acquisition_strategies
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.goals WHERE id = goal_id));

CREATE POLICY "Users can manage own acquisition strategies" ON public.acquisition_strategies
  FOR ALL USING (auth.uid() = (SELECT user_id FROM public.goals WHERE id = goal_id));

CREATE POLICY "Users can view own pipeline capacity" ON public.pipeline_capacity
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own pipeline capacity" ON public.pipeline_capacity
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view own escalation history" ON public.escalation_history
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.goals WHERE id = goal_id));
