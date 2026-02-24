-- PHASE 2: Reputation Guard + Do-Not-Contact
-- Prevents spam, high bounce rates, and reputation damage

-- Action Usage: Tracks outbound actions for rate limiting
CREATE TABLE IF NOT EXISTS public.action_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (action_type IN ('email_send', 'sms_send', 'social_post', 'api_call')),
  period_start TIMESTAMPTZ NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(user_id, action_type, period_start)
);

CREATE INDEX idx_action_usage_user_id ON public.action_usage(user_id);
CREATE INDEX idx_action_usage_action_type ON public.action_usage(action_type);
CREATE INDEX idx_action_usage_period_start ON public.action_usage(period_start DESC);

-- Do Not Contact: User-maintained list of contacts to avoid
CREATE TABLE IF NOT EXISTS public.do_not_contact (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  contact_type TEXT NOT NULL CHECK (contact_type IN ('email', 'phone')),
  contact_value TEXT NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(user_id, contact_type, contact_value)
);

CREATE INDEX idx_do_not_contact_user_id ON public.do_not_contact(user_id);
CREATE INDEX idx_do_not_contact_contact_value ON public.do_not_contact(contact_value);

-- RLS Policies
ALTER TABLE public.action_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.do_not_contact ENABLE ROW LEVEL SECURITY;

-- Users can only see their own usage
CREATE POLICY "Users can view own usage" ON public.action_usage
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "System can insert usage" ON public.action_usage
  FOR INSERT WITH CHECK (true); -- System inserts only

CREATE POLICY "System can update usage" ON public.action_usage
  FOR UPDATE USING (true); -- System updates only

-- Users can manage their own do-not-contact list
CREATE POLICY "Users can view own do-not-contact" ON public.do_not_contact
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own do-not-contact" ON public.do_not_contact
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own do-not-contact" ON public.do_not_contact
  FOR DELETE USING (auth.uid() = user_id);
