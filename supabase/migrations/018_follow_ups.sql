-- Phase 2: Follow-up sequencing support
-- Add columns to sent_emails for follow-up tracking

ALTER TABLE public.sent_emails
  ADD COLUMN IF NOT EXISTS follow_up_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_follow_up_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_follow_up_type TEXT CHECK (last_follow_up_type IN ('soft', 'value_add', 'final'));

CREATE INDEX IF NOT EXISTS idx_sent_emails_follow_ups ON public.sent_emails(goal_id, reply_received_at, follow_up_count)
  WHERE reply_received_at IS NULL;
