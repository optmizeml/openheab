-- PHASE: Notifications System
-- Email, Slack, Push, and In-app notifications

-- Notifications table (in-app notifications)
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'task_complete',
    'approval_needed',
    'execution_started',
    'execution_paused',
    'execution_failed',
    'goal_complete',
    'goal_failed',
    'connector_error',
    'rate_limit_reached',
    'system_alert'
  )),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  action_url TEXT,
  action_label TEXT,
  metadata JSONB DEFAULT '{}',
  read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX idx_notifications_read ON public.notifications(user_id, read);
CREATE INDEX idx_notifications_created_at ON public.notifications(created_at DESC);
CREATE INDEX idx_notifications_type ON public.notifications(type);

-- Email queue (for SMTP fallback)
CREATE TABLE IF NOT EXISTS public.email_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_email_queue_status ON public.email_queue(status, created_at);
CREATE INDEX idx_email_queue_user_id ON public.email_queue(user_id);

-- User notification preferences
ALTER TABLE public.user_preferences
ADD COLUMN IF NOT EXISTS notification_preferences JSONB DEFAULT '{
  "channels": {
    "email": true,
    "slack": false,
    "push": false,
    "in_app": true
  },
  "types": {
    "task_complete": {
      "enabled": true,
      "channels": ["email", "in_app"],
      "priority": "medium"
    },
    "approval_needed": {
      "enabled": true,
      "channels": ["email", "slack", "in_app"],
      "priority": "high"
    },
    "execution_started": {
      "enabled": false,
      "channels": ["in_app"],
      "priority": "low"
    },
    "execution_paused": {
      "enabled": true,
      "channels": ["email", "in_app"],
      "priority": "medium"
    },
    "execution_failed": {
      "enabled": true,
      "channels": ["email", "slack", "in_app"],
      "priority": "high"
    },
    "goal_complete": {
      "enabled": true,
      "channels": ["email", "in_app"],
      "priority": "medium"
    },
    "goal_failed": {
      "enabled": true,
      "channels": ["email", "in_app"],
      "priority": "high"
    },
    "connector_error": {
      "enabled": true,
      "channels": ["email"],
      "priority": "medium"
    },
    "rate_limit_reached": {
      "enabled": true,
      "channels": ["email", "in_app"],
      "priority": "high"
    },
    "system_alert": {
      "enabled": true,
      "channels": ["email", "slack", "in_app"],
      "priority": "urgent"
    }
  }
}'::jsonb;

-- RLS Policies
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
  ON public.notifications
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
  ON public.notifications
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "System can create notifications"
  ON public.notifications
  FOR INSERT
  WITH CHECK (true);

ALTER TABLE public.email_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own email queue"
  ON public.email_queue
  FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can manage email queue"
  ON public.email_queue
  FOR ALL
  USING (true);

-- Function to clean up old notifications (older than 30 days)
CREATE OR REPLACE FUNCTION cleanup_old_notifications()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  DELETE FROM public.notifications
  WHERE read = true
    AND created_at < NOW() - INTERVAL '30 days';
END;
$$;

-- Function to retry failed emails
CREATE OR REPLACE FUNCTION retry_failed_emails()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.email_queue
  SET status = 'pending',
      retry_count = retry_count + 1,
      updated_at = NOW()
  WHERE status = 'failed'
    AND retry_count < max_retries
    AND updated_at < NOW() - INTERVAL '1 hour';
END;
$$;
