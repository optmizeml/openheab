-- Do Not Contact List
-- Phase 7: Reputation Safety

CREATE TABLE IF NOT EXISTS public.do_not_contact (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  reason TEXT, -- 'bounced', 'unsubscribed', 'manual', 'complaint'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, email)
);

CREATE INDEX idx_do_not_contact_user_id ON public.do_not_contact(user_id);
CREATE INDEX idx_do_not_contact_email ON public.do_not_contact(email);

ALTER TABLE public.do_not_contact ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own do-not-contact list" ON public.do_not_contact
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own do-not-contact entries" ON public.do_not_contact
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own do-not-contact entries" ON public.do_not_contact
  FOR DELETE USING (auth.uid() = user_id);
