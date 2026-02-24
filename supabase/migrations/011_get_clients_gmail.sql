-- GET_CLIENTS Gmail Integration
-- Tracks sent emails for reply polling and qualification

-- Sent Emails: Track emails sent via GET_CLIENTS goals
CREATE TABLE IF NOT EXISTS public.sent_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  to_email TEXT NOT NULL,
  to_name TEXT,
  to_company TEXT,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  gmail_message_id TEXT, -- Gmail message ID after sending
  gmail_thread_id TEXT, -- Gmail thread ID for reply tracking
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reply_received_at TIMESTAMPTZ,
  reply_body TEXT,
  qualified BOOLEAN DEFAULT FALSE,
  calendly_link_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sent_emails_goal_id ON public.sent_emails(goal_id);
CREATE INDEX idx_sent_emails_user_id ON public.sent_emails(user_id);
CREATE INDEX idx_sent_emails_gmail_thread_id ON public.sent_emails(gmail_thread_id);
CREATE INDEX idx_sent_emails_reply_received ON public.sent_emails(reply_received_at) WHERE reply_received_at IS NULL;
CREATE INDEX idx_sent_emails_qualified ON public.sent_emails(qualified) WHERE qualified = FALSE;

-- RLS Policies
ALTER TABLE public.sent_emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own sent emails" ON public.sent_emails
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own sent emails" ON public.sent_emails
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own sent emails" ON public.sent_emails
  FOR UPDATE USING (auth.uid() = user_id);
