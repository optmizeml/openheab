-- Migration: 001_initial_schema.sql
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table (extends Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Identity Profiles
CREATE TABLE IF NOT EXISTS public.identity_profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tone TEXT NOT NULL DEFAULT 'professional', -- professional, casual, friendly, formal
  communication_style TEXT, -- concise, detailed, empathetic, direct
  boundaries JSONB DEFAULT '{}'::jsonb, -- time zones, days off, priorities
  priorities JSONB DEFAULT '[]'::jsonb, -- array of priority strings
  risk_tolerance TEXT DEFAULT 'medium', -- low, medium, high
  working_hours JSONB DEFAULT '{"start": "09:00", "end": "17:00", "timezone": "UTC"}'::jsonb,
  focus_blocks JSONB DEFAULT '[]'::jsonb, -- array of time blocks to protect
  rules JSONB DEFAULT '[]'::jsonb, -- custom rules array
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Permissions
CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL, -- 'email_reply', 'calendar_accept', 'task_create', etc.
  permission_level TEXT NOT NULL DEFAULT 'approval', -- 'auto', 'approval', 'forbidden'
  conditions JSONB DEFAULT '{}'::jsonb, -- conditions for auto actions
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, action_type)
);

-- Messages (Inbox)
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  channel TEXT NOT NULL, -- 'gmail', 'slack'
  external_id TEXT NOT NULL, -- external message ID
  thread_id TEXT, -- thread/conversation ID
  sender_email TEXT,
  sender_name TEXT,
  subject TEXT,
  body_text TEXT,
  body_html TEXT,
  classification TEXT DEFAULT 'pending', -- 'ignore', 'reply', 'escalate', 'pending'
  status TEXT DEFAULT 'unread', -- 'unread', 'read', 'replied', 'archived'
  agent_action TEXT, -- what the agent did
  draft_reply TEXT,
  auto_sent BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  processed_at TIMESTAMP WITH TIME ZONE,
  UNIQUE(user_id, channel, external_id)
);

-- Tasks (Work Tasks)
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  source TEXT, -- 'email', 'slack', 'manual'
  source_id TEXT, -- reference to message or other source
  priority TEXT DEFAULT 'medium', -- 'low', 'medium', 'high', 'urgent'
  status TEXT DEFAULT 'pending', -- 'pending', 'in_progress', 'completed', 'dropped'
  due_date TIMESTAMP WITH TIME ZONE,
  estimated_hours NUMERIC,
  agent_output TEXT, -- draft response, report, etc.
  requires_approval BOOLEAN DEFAULT TRUE,
  approved_at TIMESTAMP WITH TIME ZONE,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Assignments (University)
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  course_name TEXT,
  description TEXT,
  rubric JSONB, -- extracted rubric structure
  deadline TIMESTAMP WITH TIME ZONE NOT NULL,
  status TEXT DEFAULT 'pending', -- 'pending', 'planning', 'drafting', 'review', 'submitted'
  execution_plan JSONB, -- structured plan
  outline TEXT,
  sections JSONB DEFAULT '[]'::jsonb, -- array of draft sections
  submission_url TEXT,
  submitted_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Calendar Events
CREATE TABLE IF NOT EXISTS public.calendar_events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  external_id TEXT NOT NULL, -- Google Calendar event ID
  title TEXT NOT NULL,
  description TEXT,
  start_time TIMESTAMP WITH TIME ZONE NOT NULL,
  end_time TIMESTAMP WITH TIME ZONE NOT NULL,
  location TEXT,
  attendees JSONB DEFAULT '[]'::jsonb,
  status TEXT DEFAULT 'pending', -- 'pending', 'accepted', 'declined', 'tentative', 'needs_action'
  agent_decision TEXT, -- 'accept', 'reject', 'reschedule'
  decision_reason TEXT,
  is_focus_block BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, external_id)
);

-- Agent Actions (Audit Log)
CREATE TABLE IF NOT EXISTS public.agent_actions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  agent_name TEXT NOT NULL, -- 'IdentityAgent', 'InboxAgent', etc.
  action_type TEXT NOT NULL, -- 'message_classified', 'reply_drafted', 'calendar_accepted', etc.
  resource_type TEXT, -- 'message', 'task', 'calendar_event', etc.
  resource_id UUID,
  input_data JSONB,
  output_data JSONB,
  explanation TEXT NOT NULL, -- why this action was taken
  status TEXT DEFAULT 'completed', -- 'completed', 'pending_approval', 'rejected', 'error'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Daily Plans
CREATE TABLE IF NOT EXISTS public.daily_plans (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_date DATE NOT NULL,
  tasks JSONB DEFAULT '[]'::jsonb, -- array of task objects with priorities
  focus_blocks JSONB DEFAULT '[]'::jsonb,
  meetings JSONB DEFAULT '[]'::jsonb,
  dropped_items JSONB DEFAULT '[]'::jsonb, -- items automatically dropped
  status TEXT DEFAULT 'draft', -- 'draft', 'active', 'completed'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, plan_date)
);

-- Feedback Corrections
CREATE TABLE IF NOT EXISTS public.feedback_corrections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  resource_type TEXT NOT NULL, -- 'identity_profile', 'message', 'task', etc.
  resource_id UUID,
  correction_type TEXT NOT NULL, -- 'override', 'feedback', 'rule_update'
  original_action JSONB,
  correction_data JSONB,
  reason TEXT,
  applied BOOLEAN DEFAULT FALSE,
  applied_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- OAuth Connections
CREATE TABLE IF NOT EXISTS public.oauth_connections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'google', 'slack'
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  token_expires_at TIMESTAMP WITH TIME ZONE,
  scopes TEXT[],
  email TEXT,
  connected_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, provider)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_messages_user_status ON public.messages(user_id, status);
CREATE INDEX IF NOT EXISTS idx_messages_user_created ON public.messages(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON public.tasks(user_id, status);
CREATE INDEX IF NOT EXISTS idx_assignments_user_deadline ON public.assignments(user_id, deadline);
CREATE INDEX IF NOT EXISTS idx_calendar_events_user_start ON public.calendar_events(user_id, start_time);
CREATE INDEX IF NOT EXISTS idx_agent_actions_user_created ON public.agent_actions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_daily_plans_user_date ON public.daily_plans(user_id, plan_date);

-- Row Level Security (RLS) policies
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identity_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feedback_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.oauth_connections ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only access their own data (drop first for idempotency)
DROP POLICY IF EXISTS "Users can view own data" ON public.users;
CREATE POLICY "Users can view own data" ON public.users
  FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can view own identity profile" ON public.identity_profiles;
CREATE POLICY "Users can view own identity profile" ON public.identity_profiles
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own permissions" ON public.permissions;
CREATE POLICY "Users can view own permissions" ON public.permissions
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own messages" ON public.messages;
CREATE POLICY "Users can view own messages" ON public.messages
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own tasks" ON public.tasks;
CREATE POLICY "Users can view own tasks" ON public.tasks
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own assignments" ON public.assignments;
CREATE POLICY "Users can view own assignments" ON public.assignments
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own calendar events" ON public.calendar_events;
CREATE POLICY "Users can view own calendar events" ON public.calendar_events
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own agent actions" ON public.agent_actions;
CREATE POLICY "Users can view own agent actions" ON public.agent_actions
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own daily plans" ON public.daily_plans;
CREATE POLICY "Users can view own daily plans" ON public.daily_plans
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own feedback" ON public.feedback_corrections;
CREATE POLICY "Users can view own feedback" ON public.feedback_corrections
  FOR ALL USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own oauth connections" ON public.oauth_connections;
CREATE POLICY "Users can view own oauth connections" ON public.oauth_connections
  FOR ALL USING (auth.uid() = user_id);

-- Functions for updated_at timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users
    FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_identity_profiles_updated_at BEFORE UPDATE ON public.identity_profiles
    FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_permissions_updated_at BEFORE UPDATE ON public.permissions
    FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_tasks_updated_at BEFORE UPDATE ON public.tasks
    FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_assignments_updated_at BEFORE UPDATE ON public.assignments
    FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_calendar_events_updated_at BEFORE UPDATE ON public.calendar_events
    FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_daily_plans_updated_at BEFORE UPDATE ON public.daily_plans
    FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_oauth_connections_updated_at BEFORE UPDATE ON public.oauth_connections
    FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();



-- ============================================

-- Migration: 002_reliability_and_observability.sql
-- Sync Locks (prevent concurrent syncs)
CREATE TABLE IF NOT EXISTS public.sync_locks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  lock_key TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  integration TEXT NOT NULL, -- 'gmail', 'slack', 'calendar'
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sync_locks_user_integration ON public.sync_locks(user_id, integration);
CREATE INDEX IF NOT EXISTS idx_sync_locks_expires ON public.sync_locks(expires_at);

-- Metrics tracking
CREATE TABLE IF NOT EXISTS public.metrics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  metric_type TEXT NOT NULL, -- 'sync_run', 'action_created', 'token_refresh', etc.
  integration TEXT, -- 'gmail', 'slack', 'calendar', null for system-wide
  status TEXT NOT NULL, -- 'success', 'failure', 'error'
  error_message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_metrics_type_status ON public.metrics(metric_type, status);
CREATE INDEX IF NOT EXISTS idx_metrics_integration ON public.metrics(integration);
CREATE INDEX IF NOT EXISTS idx_metrics_created ON public.metrics(created_at DESC);

-- Structured Logs
CREATE TABLE IF NOT EXISTS public.logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  correlation_id TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'info', -- 'debug', 'info', 'warn', 'error'
  message TEXT NOT NULL,
  context JSONB DEFAULT '{}'::jsonb,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  integration TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_logs_correlation ON public.logs(correlation_id);
CREATE INDEX IF NOT EXISTS idx_logs_level_created ON public.logs(level, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_logs_user_created ON public.logs(user_id, created_at DESC);

-- RLS for new tables
ALTER TABLE public.sync_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own sync locks" ON public.sync_locks
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can view own metrics" ON public.metrics
  FOR SELECT USING (auth.uid() = user_id OR auth.uid() IS NULL);

CREATE POLICY "Users can view own logs" ON public.logs
  FOR SELECT USING (auth.uid() = user_id OR auth.uid() IS NULL);

-- Update permissions table to include DRAFT_ONLY tier
-- ALTER TABLE public.permissions ALTER COLUMN permission_level TYPE TEXT;
-- No migration needed, but note: permission_level now supports 'draft_only', 'approval', 'auto', 'forbidden'

-- Update agent_actions to track overrides
ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS correlation_id TEXT,
  ADD COLUMN IF NOT EXISTS overridden BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS override_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_agent_actions_correlation ON public.agent_actions(correlation_id);
CREATE INDEX IF NOT EXISTS idx_agent_actions_overridden ON public.agent_actions(overridden);



-- ============================================

-- Migration: 003_action_model_updates.sql
-- Action Model Updates for UX Redesign
-- Add fields needed for new Home screen: risk_level, undo_possible, user_visible_summary, user_visible_why

ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS risk_level TEXT, -- 'safe', 'sensitive', 'forbidden'
  ADD COLUMN IF NOT EXISTS undo_possible BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS user_visible_summary TEXT, -- Short "what" for UI
  ADD COLUMN IF NOT EXISTS user_visible_why TEXT; -- Short "why" for UI

-- Update status enum to include new states
-- Note: PostgreSQL doesn't support ALTER TYPE easily, so we'll just ensure these strings are handled
-- Status values now include: queued, running, executed, failed, needs_user, overridden, blocked

-- Index for filtering by status
CREATE INDEX IF NOT EXISTS idx_agent_actions_status_risk ON public.agent_actions(status, risk_level);
CREATE INDEX IF NOT EXISTS idx_agent_actions_needs_user ON public.agent_actions(user_id, status) WHERE status = 'needs_user';

-- Add autopilot setting to identity profiles
ALTER TABLE public.identity_profiles
  ADD COLUMN IF NOT EXISTS autopilot_enabled BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS autopilot_mode TEXT DEFAULT 'safe_autopilot'; -- 'safe_autopilot', 'approval_heavy', 'full_autopilot'

-- Add quiet hours to identity profiles
ALTER TABLE public.identity_profiles
  ADD COLUMN IF NOT EXISTS quiet_hours JSONB DEFAULT '{"enabled": false, "start": "22:00", "end": "08:00"}'::jsonb;



-- ============================================

-- Migration: 004_onboarding_checklist.sql
-- Onboarding checklist tracking
-- Add onboarding completion status to identity_profiles

ALTER TABLE public.identity_profiles
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS onboarding_checklist JSONB DEFAULT '{
    "connect_google": false,
    "connect_slack": false,
    "run_first_sync": false,
    "review_needs_you": false,
    "set_autopilot_mode": false
  }'::jsonb;



-- ============================================

-- Migration: 005_confidence_scoring.sql
-- Confidence Scoring for Execute-First Behavior

ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS confidence_score NUMERIC DEFAULT 0.5 CHECK (confidence_score >= 0 AND confidence_score <= 1),
  ADD COLUMN IF NOT EXISTS confidence_reason TEXT;

-- Add index for confidence-based queries
CREATE INDEX IF NOT EXISTS idx_agent_actions_confidence ON public.agent_actions(confidence_score, risk_level);

-- Learning feedback tracking (extend existing feedback_corrections)
ALTER TABLE public.feedback_corrections
  ADD COLUMN IF NOT EXISTS pattern_match JSONB, -- Store pattern for learning
  ADD COLUMN IF NOT EXISTS confidence_impact NUMERIC; -- How much this feedback affects confidence



-- ============================================

-- Migration: 006_idempotency_and_locks.sql
-- Idempotency and Concurrency Control
-- Priority 0: Prevent duplicate executions and concurrent runs

-- Add dedupe_key to agent_actions for deterministic idempotency
ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS dedupe_key TEXT;

-- Create unique index on (user_id, dedupe_key) to prevent duplicates at DB level
-- This ensures that even if two orchestrator runs happen simultaneously, only one action is created
CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_actions_dedupe 
  ON public.agent_actions(user_id, dedupe_key) 
  WHERE dedupe_key IS NOT NULL;

-- Execution locks table to prevent concurrent orchestrator/sync runs
CREATE TABLE IF NOT EXISTS public.execution_locks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  lock_type TEXT NOT NULL, -- 'orchestrator', 'gmail_sync', 'calendar_sync', 'slack_sync', 'command'
  lock_key TEXT NOT NULL, -- Specific identifier (e.g., user_id for orchestrator, user_id+integration for sync)
  acquired_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL, -- TTL for automatic expiration
  metadata JSONB, -- Store run_id, correlation_id, etc.
  UNIQUE(user_id, lock_type, lock_key)
);

-- Index for cleanup of expired locks
CREATE INDEX IF NOT EXISTS idx_execution_locks_expires 
  ON public.execution_locks(expires_at);

-- Function to clean up expired locks (run periodically via cron)
CREATE OR REPLACE FUNCTION cleanup_expired_locks()
RETURNS void AS $$
BEGIN
  DELETE FROM public.execution_locks WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Add risk_reason_code to agent_actions for deterministic risk classification
ALTER TABLE public.agent_actions
  ADD COLUMN IF NOT EXISTS risk_reason_code TEXT; -- 'FINANCIAL', 'LEGAL', 'HR', 'REPUTATION', 'MEDICAL', 'EXPLICIT', 'UNCLEAR_INTENT', 'OTHER', null for safe

-- Orchestrator run summaries table for observability
CREATE TABLE IF NOT EXISTS public.orchestrator_runs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  run_id TEXT NOT NULL UNIQUE, -- Correlation ID for this run
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  finished_at TIMESTAMP WITH TIME ZONE,
  status TEXT DEFAULT 'running', -- 'running', 'completed', 'failed', 'exceeded_budget'
  actions_created INTEGER DEFAULT 0,
  actions_executed INTEGER DEFAULT 0,
  actions_failed INTEGER DEFAULT 0,
  actions_needs_user INTEGER DEFAULT 0,
  actions_blocked INTEGER DEFAULT 0,
  max_actions_per_run INTEGER DEFAULT 25,
  max_sends_per_run INTEGER DEFAULT 10,
  provider_errors JSONB DEFAULT '[]'::jsonb, -- Array of error objects
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_orchestrator_runs_user_created 
  ON public.orchestrator_runs(user_id, started_at DESC);

CREATE INDEX IF NOT EXISTS idx_orchestrator_runs_run_id 
  ON public.orchestrator_runs(run_id);



-- ============================================

-- Migration: 007_beta_launch.sql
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



-- ============================================

-- Migration: 008_billing_hardening.sql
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



-- ============================================

-- Migration: 009_universal_execution_os.sql
-- Universal Execution OS: Projects + Deliverables System
-- This enables zero-config execution without requiring integrations

-- Projects table: High-level goals users want executed
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal TEXT NOT NULL, -- Natural language goal: "Build me a SaaS", "Launch a landing page"
  success_definition TEXT, -- Optional explicit success criteria
  constraints JSONB DEFAULT '{}', -- {time, budget, risk, etc.}
  state TEXT NOT NULL DEFAULT 'running' CHECK (state IN ('running', 'blocked', 'completed', 'paused')),
  playbook_id TEXT, -- Which playbook is handling this (internal)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_projects_user_id ON public.projects(user_id);
CREATE INDEX idx_projects_state ON public.projects(state);

-- Deliverables table: Real outputs from projects
CREATE TABLE IF NOT EXISTS public.deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL, -- "Landing page copy", "App scaffold", "Pitch deck"
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('shipped', 'in_progress', 'needs_you')),
  artifact_type TEXT, -- 'code', 'document', 'message', 'design', 'other'
  artifact_path TEXT, -- Path to generated artifact (e.g., /generated/<project_id>/landing-page.html)
  artifact_url TEXT, -- Download URL
  explanation TEXT, -- "What I did" + "Why"
  metadata JSONB DEFAULT '{}', -- Additional context
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  shipped_at TIMESTAMPTZ
);

CREATE INDEX idx_deliverables_project_id ON public.deliverables(project_id);
CREATE INDEX idx_deliverables_status ON public.deliverables(status);

-- Playbooks table: Internal execution strategies (invisible to users)
CREATE TABLE IF NOT EXISTS public.playbooks (
  id TEXT PRIMARY KEY, -- 'build_saas', 'launch_landing_page', 'create_business'
  name TEXT NOT NULL,
  description TEXT,
  strategy JSONB NOT NULL, -- Execution strategy definition
  required_integrations TEXT[], -- Optional: which integrations enhance this playbook
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Human Delegation: Track contractor/outsourcing tasks
CREATE TABLE IF NOT EXISTS public.delegation_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  deliverable_id UUID REFERENCES public.deliverables(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  task_description TEXT NOT NULL, -- "Design a logo", "Build the backend"
  contractor_email TEXT, -- If known
  outreach_message TEXT, -- Generated message
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'responded', 'scheduled', 'in_progress', 'completed', 'declined')),
  response_data JSONB DEFAULT '{}', -- Contractor responses
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_delegation_tasks_user_id ON public.delegation_tasks(user_id);
CREATE INDEX idx_delegation_tasks_status ON public.delegation_tasks(status);

-- RLS Policies
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deliverables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playbooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegation_tasks ENABLE ROW LEVEL SECURITY;

-- Projects: Users can only see their own
CREATE POLICY "Users can view own projects" ON public.projects
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own projects" ON public.projects
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects" ON public.projects
  FOR UPDATE USING (auth.uid() = user_id);

-- Deliverables: Users can only see their own (via project)
CREATE POLICY "Users can view own deliverables" ON public.deliverables
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = deliverables.project_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create own deliverables" ON public.deliverables
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = deliverables.project_id
      AND projects.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own deliverables" ON public.deliverables
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.projects
      WHERE projects.id = deliverables.project_id
      AND projects.user_id = auth.uid()
    )
  );

-- Playbooks: Read-only for all authenticated users (internal use)
CREATE POLICY "Authenticated users can view playbooks" ON public.playbooks
  FOR SELECT USING (auth.role() = 'authenticated');

-- Delegation tasks: Users can only see their own
CREATE POLICY "Users can view own delegation tasks" ON public.delegation_tasks
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own delegation tasks" ON public.delegation_tasks
  FOR ALL USING (auth.uid() = user_id);

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON public.projects
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_deliverables_updated_at BEFORE UPDATE ON public.deliverables
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

CREATE TRIGGER update_delegation_tasks_updated_at BEFORE UPDATE ON public.delegation_tasks
  FOR EACH ROW EXECUTE PROCEDURE update_updated_at_column();

-- Insert default playbooks
INSERT INTO public.playbooks (id, name, description, strategy, required_integrations) VALUES
('build_saas', 'Build a SaaS', 'Complete SaaS creation playbook', '{"steps": ["market_research", "pricing_strategy", "landing_page", "mvp_spec", "code_scaffold"]}', ARRAY[]::TEXT[]),
('launch_landing_page', 'Launch Landing Page', 'Create and deploy a landing page', '{"steps": ["copy_generation", "design_spec", "html_generation", "deployment_guide"]}', ARRAY[]::TEXT[]),
('create_business', 'Create a Business', 'Full business creation from idea to launch', '{"steps": ["idea_validation", "business_plan", "legal_structure", "branding", "go_to_market"]}', ARRAY[]::TEXT[]),
('build_app', 'Build an App', 'Generate complete app scaffold', '{"steps": ["architecture", "code_scaffold", "readme", "deployment"]}', ARRAY[]::TEXT[]),
('get_clients', 'Get Clients', 'Outreach and client acquisition', '{"steps": ["target_research", "outreach_messages", "follow_up"]}', ARRAY[]::TEXT[])
ON CONFLICT (id) DO NOTHING;



-- ============================================

-- Migration: 010_executeos_core.sql
-- ExecuteOS Core Schema
-- Outcome-Only Execution Layer

-- Goals: User's desired outcomes
CREATE TABLE IF NOT EXISTS public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('GET_CLIENTS', 'APPLY_JOBS', 'RUN_SOCIAL')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'paused', 'completed', 'failed')),
  input_json JSONB NOT NULL DEFAULT '{}', -- User's answers to start questions
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  paused_at TIMESTAMPTZ,
  error_message TEXT
);

CREATE INDEX idx_goals_user_id ON public.goals(user_id);
CREATE INDEX idx_goals_type ON public.goals(type);
CREATE INDEX idx_goals_status ON public.goals(status);

-- Execution Runs: Individual execution attempts
CREATE TABLE IF NOT EXISTS public.execution_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed', 'canceled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  error TEXT,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_execution_runs_goal_id ON public.execution_runs(goal_id);
CREATE INDEX idx_execution_runs_status ON public.execution_runs(status);

-- Execution Events: Timeline feed
CREATE TABLE IF NOT EXISTS public.execution_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES public.execution_runs(id) ON DELETE CASCADE,
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  kind TEXT NOT NULL CHECK (kind IN ('action', 'result', 'error', 'metric', 'info')),
  message TEXT NOT NULL,
  data_json JSONB DEFAULT '{}'
);

CREATE INDEX idx_execution_events_run_id ON public.execution_events(run_id);
CREATE INDEX idx_execution_events_goal_id ON public.execution_events(goal_id);
CREATE INDEX idx_execution_events_ts ON public.execution_events(ts DESC);

-- Outcome Metrics: Counter metrics per goal
CREATE TABLE IF NOT EXISTS public.outcome_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  key TEXT NOT NULL, -- e.g., 'clients_contacted', 'applications_submitted', 'posts_published'
  value NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(goal_id, key)
);

CREATE INDEX idx_outcome_metrics_goal_id ON public.outcome_metrics(goal_id);
CREATE INDEX idx_outcome_metrics_key ON public.outcome_metrics(key);

-- RLS Policies
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.execution_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.execution_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outcome_metrics ENABLE ROW LEVEL SECURITY;

-- Goals: Users can only see their own
CREATE POLICY "Users can view own goals" ON public.goals
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can create own goals" ON public.goals
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own goals" ON public.goals
  FOR UPDATE USING (auth.uid() = user_id);

-- Execution Runs: Users can only see their own (via goal)
CREATE POLICY "Users can view own execution runs" ON public.execution_runs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_runs.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create own execution runs" ON public.execution_runs
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_runs.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own execution runs" ON public.execution_runs
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_runs.goal_id
      AND goals.user_id = auth.uid()
    )
  );

-- Execution Events: Users can only see their own (via goal)
CREATE POLICY "Users can view own execution events" ON public.execution_events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_events.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create own execution events" ON public.execution_events
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = execution_events.goal_id
      AND goals.user_id = auth.uid()
    )
  );

-- Outcome Metrics: Users can only see their own (via goal)
CREATE POLICY "Users can view own outcome metrics" ON public.outcome_metrics
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = outcome_metrics.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can manage own outcome metrics" ON public.outcome_metrics
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = outcome_metrics.goal_id
      AND goals.user_id = auth.uid()
    )
  );

-- Function to update outcome metric
CREATE OR REPLACE FUNCTION update_outcome_metric(
  p_goal_id UUID,
  p_key TEXT,
  p_value NUMERIC
) RETURNS void AS $$
BEGIN
  INSERT INTO public.outcome_metrics (goal_id, key, value, updated_at)
  VALUES (p_goal_id, p_key, p_value, NOW())
  ON CONFLICT (goal_id, key)
  DO UPDATE SET
    value = p_value,
    updated_at = NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;



-- ============================================

-- Migration: 011_get_clients_gmail.sql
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



-- ============================================

-- Migration: 012_add_warning_event_kind.sql
-- Add 'warning' event kind to execution_events
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN ('action', 'result', 'error', 'metric', 'info', 'warning'));



-- ============================================

-- Migration: 013_universal_execution.sql
-- Universal Execution System
-- Adds intentText, CUSTOM_EXECUTION type, and execution plan support

-- Add intentText to goals
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS intent_text TEXT;

-- Add constraints JSONB for execution preferences
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS constraints_json JSONB DEFAULT '{}';

-- Add execution plan storage
ALTER TABLE public.execution_runs
  ADD COLUMN IF NOT EXISTS execution_plan JSONB DEFAULT '[]';

-- Update goal type constraint to include CUSTOM_EXECUTION
ALTER TABLE public.goals
  DROP CONSTRAINT IF EXISTS goals_type_check;

ALTER TABLE public.goals
  ADD CONSTRAINT goals_type_check
  CHECK (type IN ('GET_CLIENTS', 'APPLY_JOBS', 'RUN_SOCIAL', 'CUSTOM_EXECUTION'));

-- Extend event kinds for universal execution
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN (
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed'
  ));

-- Add index for intent_text search
CREATE INDEX IF NOT EXISTS idx_goals_intent_text ON public.goals USING gin(to_tsvector('english', intent_text));

-- Add index for constraints_json
CREATE INDEX IF NOT EXISTS idx_goals_constraints ON public.goals USING gin(constraints_json);



-- ============================================

-- Migration: 014_deliverables.sql
-- Deliverables System
-- Guaranteed Value Mode: Every goal produces tangible deliverables

-- Deliverables table
CREATE TABLE IF NOT EXISTS public.deliverables (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  type TEXT NOT NULL, -- 'plan', 'draft', 'list', 'next_actions', 'script', 'template', 'schedule'
  title TEXT NOT NULL,
  content_json JSONB, -- Structured content (for lists, plans, etc.)
  content_text TEXT, -- Plain text content (for drafts, scripts, etc.)
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_deliverables_goal_id ON public.deliverables(goal_id);
CREATE INDEX idx_deliverables_type ON public.deliverables(type);
CREATE INDEX idx_deliverables_status ON public.deliverables(status);

-- RLS Policies
ALTER TABLE public.deliverables ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own deliverables" ON public.deliverables
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = deliverables.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create own deliverables" ON public.deliverables
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = deliverables.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own deliverables" ON public.deliverables
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.goals
      WHERE goals.id = deliverables.goal_id
      AND goals.user_id = auth.uid()
    )
  );

-- Add deliverable_created event kind
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN (
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed',
    'deliverable_created'
  ));



-- ============================================

-- Migration: 015_user_plans.sql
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



-- ============================================

-- Migration: 016_leads.sql
-- Lead Sourcing System
-- First-class execution capability for lead discovery and management

-- Leads table
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT,
  company TEXT,
  role TEXT,
  website TEXT,
  source TEXT NOT NULL CHECK (source IN ('csv', 'paste', 'auto', 'api')),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'replied', 'qualified', 'ignored')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  -- Deduplication: one lead per email per goal
  UNIQUE(goal_id, email)
);

CREATE INDEX idx_leads_goal_id ON public.leads(goal_id);
CREATE INDEX idx_leads_user_id ON public.leads(user_id);
CREATE INDEX idx_leads_email ON public.leads(email);
CREATE INDEX idx_leads_status ON public.leads(status);
CREATE INDEX idx_leads_source ON public.leads(source);

-- Enable RLS
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- Users can view their own leads
CREATE POLICY "Users can view own leads" ON public.leads
  FOR SELECT USING (auth.uid() = user_id);

-- Users can create their own leads
CREATE POLICY "Users can create own leads" ON public.leads
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update their own leads
CREATE POLICY "Users can update own leads" ON public.leads
  FOR UPDATE USING (auth.uid() = user_id);

-- Function to get leads for a goal
CREATE OR REPLACE FUNCTION public.get_goal_leads(p_goal_id UUID)
RETURNS TABLE (
  id UUID,
  email TEXT,
  name TEXT,
  company TEXT,
  role TEXT,
  website TEXT,
  source TEXT,
  status TEXT,
  created_at TIMESTAMPTZ
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    l.id,
    l.email,
    l.name,
    l.company,
    l.role,
    l.website,
    l.source,
    l.status,
    l.created_at
  FROM public.leads l
  WHERE l.goal_id = p_goal_id
  ORDER BY l.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to count leads by status for a goal
CREATE OR REPLACE FUNCTION public.count_goal_leads_by_status(p_goal_id UUID)
RETURNS TABLE (
  status TEXT,
  count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    l.status,
    COUNT(*)::BIGINT as count
  FROM public.leads l
  WHERE l.goal_id = p_goal_id
  GROUP BY l.status;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add new event kinds for lead sourcing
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
    'upgrade_required', 'rate_limited', 'cap_reached',
    'leads_imported', 'leads_deduped', 'lead_search_started', 'lead_found', 'leads_sourced'
  ));



-- ============================================

-- Migration: 017_phase1_plan_step_created.sql
-- Phase 1: Add plan_step_created event kind
-- This event is emitted for each step when a plan is generated

-- Update event kind constraint to include plan_step_created
ALTER TABLE public.execution_events
  DROP CONSTRAINT IF EXISTS execution_events_kind_check;

ALTER TABLE public.execution_events
  ADD CONSTRAINT execution_events_kind_check
  CHECK (kind IN (
    'action', 'result', 'error', 'metric', 'info', 'warning',
    'intent_received', 'plan_generated', 'plan_step_created', 'plan_step_started', 'plan_step_completed',
    'plan_step_simulated', 'integration_required', 'user_input_requested',
    'execution_paused', 'execution_resumed', 'execution_completed',
    'deliverable_created',
    'upgrade_required', 'rate_limited', 'cap_reached',
    'leads_imported', 'leads_deduped', 'lead_search_started', 'lead_found', 'leads_sourced',
    'step_paused', 'assisted_execute_ready', 'browser_operator_ready'
  ));



-- ============================================

-- Migration: 017_recurring_goals.sql
-- Recurring Goals and Execution Memory
-- Enables "forever-running" responsibilities and learning from outcomes

-- Add recurrence to goals
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS recurrence TEXT CHECK (recurrence IN ('once', 'daily', 'weekly', 'monthly', 'forever'));

ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS next_run_at TIMESTAMPTZ;

ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS last_completed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_goals_recurrence ON public.goals(recurrence);
CREATE INDEX IF NOT EXISTS idx_goals_next_run_at ON public.goals(next_run_at) WHERE next_run_at IS NOT NULL;

-- Execution memory table (learns from outcomes)
CREATE TABLE IF NOT EXISTS public.execution_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_type TEXT,
  intent_pattern TEXT, -- Pattern of intent (for matching similar goals)
  what_worked JSONB, -- Successful strategies, approaches, messages
  what_failed JSONB, -- Failed attempts, reasons
  user_preferences JSONB, -- User's preferred approaches
  response_patterns JSONB, -- How recipients respond
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_memory_user_id ON public.execution_memory(user_id);
CREATE INDEX idx_execution_memory_goal_type ON public.execution_memory(goal_type);

-- Enable RLS
ALTER TABLE public.execution_memory ENABLE ROW LEVEL SECURITY;

-- Users can view their own execution memory
CREATE POLICY "Users can view own execution memory" ON public.execution_memory
  FOR SELECT USING (auth.uid() = user_id);

-- Users can update their own execution memory
CREATE POLICY "Users can update own execution memory" ON public.execution_memory
  FOR UPDATE USING (auth.uid() = user_id);

-- Execution audit log (for enterprise trust)
CREATE TABLE IF NOT EXISTS public.execution_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES public.execution_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL, -- 'capability_executed', 'policy_decision', 'cap_check', 'approval_requested'
  capability TEXT,
  decision TEXT, -- Policy decision made
  params JSONB, -- Action parameters
  result JSONB, -- Action result
  risk_level TEXT, -- 'safe', 'sensitive', 'forbidden'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_audit_goal_id ON public.execution_audit(goal_id);
CREATE INDEX idx_execution_audit_run_id ON public.execution_audit(run_id);
CREATE INDEX idx_execution_audit_user_id ON public.execution_audit(user_id);
CREATE INDEX idx_execution_audit_action_type ON public.execution_audit(action_type);
CREATE INDEX idx_execution_audit_created_at ON public.execution_audit(created_at);

-- Enable RLS
ALTER TABLE public.execution_audit ENABLE ROW LEVEL SECURITY;

-- Users can view their own audit logs
CREATE POLICY "Users can view own audit logs" ON public.execution_audit
  FOR SELECT USING (auth.uid() = user_id);

-- Function to get execution memory for a goal type
CREATE OR REPLACE FUNCTION public.get_execution_memory(p_user_id UUID, p_goal_type TEXT)
RETURNS TABLE (
  what_worked JSONB,
  what_failed JSONB,
  user_preferences JSONB,
  response_patterns JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(em.what_worked, '{}'::JSONB),
    COALESCE(em.what_failed, '{}'::JSONB),
    COALESCE(em.user_preferences, '{}'::JSONB),
    COALESCE(em.response_patterns, '{}'::JSONB)
  FROM public.execution_memory em
  WHERE em.user_id = p_user_id
    AND (em.goal_type = p_goal_type OR em.goal_type IS NULL)
  ORDER BY em.updated_at DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update execution memory
CREATE OR REPLACE FUNCTION public.update_execution_memory(
  p_user_id UUID,
  p_goal_type TEXT,
  p_what_worked JSONB DEFAULT NULL,
  p_what_failed JSONB DEFAULT NULL,
  p_user_preferences JSONB DEFAULT NULL,
  p_response_patterns JSONB DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  memory_id UUID;
BEGIN
  -- Get or create memory record
  SELECT id INTO memory_id
  FROM public.execution_memory
  WHERE user_id = p_user_id
    AND (goal_type = p_goal_type OR (goal_type IS NULL AND p_goal_type IS NULL))
  LIMIT 1;

  IF memory_id IS NULL THEN
    INSERT INTO public.execution_memory (
      user_id, goal_type, what_worked, what_failed, user_preferences, response_patterns
    )
    VALUES (
      p_user_id, p_goal_type,
      COALESCE(p_what_worked, '{}'::JSONB),
      COALESCE(p_what_failed, '{}'::JSONB),
      COALESCE(p_user_preferences, '{}'::JSONB),
      COALESCE(p_response_patterns, '{}'::JSONB)
    )
    RETURNING id INTO memory_id;
  ELSE
    UPDATE public.execution_memory
    SET
      what_worked = COALESCE(p_what_worked, what_worked),
      what_failed = COALESCE(p_what_failed, what_failed),
      user_preferences = COALESCE(p_user_preferences, user_preferences),
      response_patterns = COALESCE(p_response_patterns, response_patterns),
      updated_at = NOW()
    WHERE id = memory_id;
  END IF;

  RETURN memory_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;



-- ============================================

-- Migration: 018_follow_ups.sql
-- Phase 2: Follow-up sequencing support
-- Add columns to sent_emails for follow-up tracking

ALTER TABLE public.sent_emails
  ADD COLUMN IF NOT EXISTS follow_up_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_follow_up_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_follow_up_type TEXT CHECK (last_follow_up_type IN ('soft', 'value_add', 'final'));

CREATE INDEX IF NOT EXISTS idx_sent_emails_follow_ups ON public.sent_emails(goal_id, reply_received_at, follow_up_count)
  WHERE reply_received_at IS NULL;



-- ============================================

-- Migration: 018_universal_execution_spectrum.sql
-- Universal Execution Spectrum
-- Add new execution modes and event kinds

-- Update execution_events kind constraint to include new event types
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
    'upgrade_required', 'rate_limited', 'cap_reached',
    'leads_imported', 'leads_deduped', 'lead_search_started', 'lead_found', 'leads_sourced',
    'step_paused', 'assisted_execute_ready', 'browser_operator_ready'
  ));



-- ============================================

-- Migration: 019_phase4_recurring_enhancements.sql
-- Phase 4: Recurring Responsibility Enhancements
-- Adds pause/resume support and improves recurring goal management

-- Add paused_at field to goals (for recurring goals)
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS paused_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_goals_paused_at ON public.goals(paused_at) WHERE paused_at IS NOT NULL;

-- Update recurring goals cron to skip paused goals
-- (This is handled in application code, but index helps)

-- Add function to check if goal should run (considers paused state)
CREATE OR REPLACE FUNCTION public.should_run_recurring_goal(p_goal_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  goal_record RECORD;
BEGIN
  SELECT recurrence, next_run_at, paused_at, status
  INTO goal_record
  FROM public.goals
  WHERE id = p_goal_id;

  -- Don't run if paused
  IF goal_record.paused_at IS NOT NULL THEN
    RETURN FALSE;
  END IF;

  -- Don't run if not recurring
  IF goal_record.recurrence = 'once' OR goal_record.recurrence IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Don't run if next_run_at is in the future
  IF goal_record.next_run_at IS NULL OR goal_record.next_run_at > NOW() THEN
    RETURN FALSE;
  END IF;

  -- Don't run if status is not completed or running
  IF goal_record.status NOT IN ('completed', 'running') THEN
    RETURN FALSE;
  END IF;

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;



-- ============================================

-- Migration: 020_phase6_public_sharing.sql
-- Phase 6: Public Sharing and Gallery
-- Enables shareable execution receipts and public gallery

-- Add public flag to goals
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS public BOOLEAN DEFAULT FALSE NOT NULL;

-- Add share_token for secure sharing (optional, for future)
ALTER TABLE public.goals
  ADD COLUMN IF NOT EXISTS share_token TEXT;

-- Create index for gallery queries
CREATE INDEX IF NOT EXISTS idx_goals_public ON public.goals(public, status, created_at DESC) WHERE public = TRUE;

-- Create unique index on share_token (if using tokens)
CREATE UNIQUE INDEX IF NOT EXISTS idx_goals_share_token ON public.goals(share_token) WHERE share_token IS NOT NULL;

-- Function to generate share token (optional)
CREATE OR REPLACE FUNCTION public.generate_share_token()
RETURNS TEXT AS $$
BEGIN
  RETURN encode(gen_random_bytes(16), 'base64url');
END;
$$ LANGUAGE plpgsql;



-- ============================================

-- Migration: 020_user_memory.sql
-- User Memory Table
-- Lightweight memory system for user preferences and context

CREATE TABLE IF NOT EXISTS public.user_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_memory_user_id ON public.user_memory(user_id);
CREATE INDEX IF NOT EXISTS idx_user_memory_created_at ON public.user_memory(created_at DESC);

-- Enable RLS
ALTER TABLE public.user_memory ENABLE ROW LEVEL SECURITY;

-- Users can view their own memories
CREATE POLICY "Users can view own memories" ON public.user_memory
  FOR SELECT USING (auth.uid() = user_id);

-- Users can insert their own memories
CREATE POLICY "Users can insert own memories" ON public.user_memory
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Users can update their own memories
CREATE POLICY "Users can update own memories" ON public.user_memory
  FOR UPDATE USING (auth.uid() = user_id);

-- Users can delete their own memories
CREATE POLICY "Users can delete own memories" ON public.user_memory
  FOR DELETE USING (auth.uid() = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_user_memory_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

DROP TRIGGER IF EXISTS update_user_memory_updated_at ON public.user_memory;
CREATE TRIGGER update_user_memory_updated_at 
  BEFORE UPDATE ON public.user_memory
  FOR EACH ROW 
  EXECUTE FUNCTION update_user_memory_updated_at();



-- ============================================

-- Migration: 021_autonomous_revenue_engine.sql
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



-- ============================================

-- Migration: 021_browser_storage_state.sql
-- Browser Storage State
-- Phase 2: Per-user encrypted storage state for browser automation

CREATE TABLE IF NOT EXISTS public.browser_storage_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  state JSONB NOT NULL, -- Encrypted browser storage state (cookies, localStorage, etc.)
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX idx_browser_storage_state_user_id ON public.browser_storage_state(user_id);

ALTER TABLE public.browser_storage_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own browser storage state" ON public.browser_storage_state
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update own browser storage state" ON public.browser_storage_state
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own browser storage state" ON public.browser_storage_state
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Execution Screenshots (if not exists)
CREATE TABLE IF NOT EXISTS public.execution_screenshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES public.execution_runs(id) ON DELETE CASCADE,
  step_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  screenshot_data TEXT NOT NULL, -- Base64 encoded
  dom_snapshot TEXT, -- HTML snapshot
  url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_screenshots_goal_id ON public.execution_screenshots(goal_id);
CREATE INDEX idx_execution_screenshots_run_id ON public.execution_screenshots(run_id);
CREATE INDEX idx_execution_screenshots_user_id ON public.execution_screenshots(user_id);

ALTER TABLE public.execution_screenshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own screenshots" ON public.execution_screenshots
  FOR SELECT USING (auth.uid() = user_id);



-- ============================================

-- Migration: 022_tasks.sql
-- Tasks Table
-- Phase 5: Lightweight Task Spine

CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES public.goals(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  due_date TIMESTAMPTZ,
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')) DEFAULT 'medium',
  status TEXT CHECK (status IN ('open', 'completed', 'snoozed')) DEFAULT 'open',
  snoozed_until TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_user_id ON public.tasks(user_id);
CREATE INDEX idx_tasks_goal_id ON public.tasks(goal_id);
CREATE INDEX idx_tasks_status ON public.tasks(status);
CREATE INDEX idx_tasks_due_date ON public.tasks(due_date) WHERE due_date IS NOT NULL;

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own tasks" ON public.tasks
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own tasks" ON public.tasks
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own tasks" ON public.tasks
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own tasks" ON public.tasks
  FOR DELETE USING (auth.uid() = user_id);



-- ============================================

-- Migration: 022_universal_responsibility.sql
-- Universal Responsibility Replacement System
-- Core model for handling ANY responsibility across all domains

-- Responsibilities: Universal model for any responsibility
CREATE TABLE IF NOT EXISTS public.responsibilities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES public.goals(id) ON DELETE CASCADE, -- Links to existing goal if migrated
  outcome TEXT NOT NULL, -- What should be achieved
  domain TEXT NOT NULL CHECK (domain IN ('business', 'work', 'school', 'home', 'life', 'admin')),
  archetype TEXT, -- e.g., 'service_business', 'student', 'employee', 'homeowner', 'freelancer'
  constraints_json JSONB DEFAULT '{}', -- budget, time, risk, platforms
  rules_json JSONB DEFAULT '{}', -- do, dont, requireApproval
  cadence TEXT NOT NULL DEFAULT 'once' CHECK (cadence IN ('once', 'daily', 'weekly', 'monthly', 'forever')),
  escalation_json JSONB DEFAULT '{}', -- triggers, actions
  memory_json JSONB DEFAULT '{}', -- whatWorked, whatFailed, preferences
  stop_conditions_json JSONB DEFAULT '{}', -- success, failure, harm
  state TEXT NOT NULL DEFAULT 'pre_validation' CHECK (state IN (
    'pre_validation', 'under_converting', 'overloaded', 'blocked', 'stable', 'scaling', 'complete'
  )),
  strategy_json JSONB DEFAULT '{}', -- Strategy object
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paused_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

CREATE INDEX idx_responsibilities_user_id ON public.responsibilities(user_id);
CREATE INDEX idx_responsibilities_goal_id ON public.responsibilities(goal_id);
CREATE INDEX idx_responsibilities_domain ON public.responsibilities(domain);
CREATE INDEX idx_responsibilities_state ON public.responsibilities(state);
CREATE INDEX idx_responsibilities_cadence ON public.responsibilities(cadence) WHERE cadence != 'once';

-- Context Classifications: Domain and archetype detection
CREATE TABLE IF NOT EXISTS public.context_classifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  intent_text TEXT NOT NULL,
  detected_domain TEXT NOT NULL,
  detected_archetype TEXT,
  confidence DECIMAL(3, 2), -- 0.00 to 1.00
  reasoning TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_context_classifications_responsibility_id ON public.context_classifications(responsibility_id);

-- State Transitions: Track state changes
CREATE TABLE IF NOT EXISTS public.state_transitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  from_state TEXT,
  to_state TEXT NOT NULL,
  trigger_event TEXT, -- What caused the transition
  data_json JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_state_transitions_responsibility_id ON public.state_transitions(responsibility_id);
CREATE INDEX idx_state_transitions_created_at ON public.state_transitions(created_at);

-- Strategy Objects: Universal strategy model
CREATE TABLE IF NOT EXISTS public.strategy_objects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  approach TEXT NOT NULL, -- Chosen approach
  assumptions JSONB DEFAULT '{}', -- Explicit assumptions
  success_thresholds JSONB DEFAULT '{}', -- What defines success
  failure_thresholds JSONB DEFAULT '{}', -- What defines failure
  replacement_strategies JSONB DEFAULT '[]', -- Alternative approaches if this fails
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_strategy_objects_responsibility_id ON public.strategy_objects(responsibility_id);

-- Negative Intelligence: Forbidden actions and waste detection
CREATE TABLE IF NOT EXISTS public.negative_intelligence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL, -- 'forbidden', 'waste', 'harm'
  action_description TEXT NOT NULL,
  reason TEXT NOT NULL,
  prevented_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_negative_intelligence_responsibility_id ON public.negative_intelligence(responsibility_id);

-- Outcome Ownership: Verify outcomes and detect failures
CREATE TABLE IF NOT EXISTS public.outcome_ownership (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  expected_outcome TEXT NOT NULL,
  actual_outcome TEXT,
  achieved BOOLEAN DEFAULT FALSE,
  failure_reason TEXT,
  corrections_applied JSONB DEFAULT '[]',
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_outcome_ownership_responsibility_id ON public.outcome_ownership(responsibility_id);
CREATE INDEX idx_outcome_ownership_achieved ON public.outcome_ownership(achieved);

-- Enable RLS
ALTER TABLE public.responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.context_classifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.state_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.strategy_objects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.negative_intelligence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outcome_ownership ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only access their own responsibilities
CREATE POLICY "Users can view own responsibilities" ON public.responsibilities
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can manage own responsibilities" ON public.responsibilities
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Users can view own context classifications" ON public.context_classifications
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));

CREATE POLICY "Users can view own state transitions" ON public.state_transitions
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));

CREATE POLICY "Users can view own strategy objects" ON public.strategy_objects
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));

CREATE POLICY "Users can view own negative intelligence" ON public.negative_intelligence
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));

CREATE POLICY "Users can view own outcome ownership" ON public.outcome_ownership
  FOR SELECT USING (auth.uid() = (SELECT user_id FROM public.responsibilities WHERE id = responsibility_id));



-- ============================================

-- Migration: 023_do_not_contact.sql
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



-- ============================================

-- Migration: 024_closed_beta.sql
-- Closed Beta Mode
-- Phase 1: Beta infrastructure

-- Beta interactions log (privacy-safe, anonymized)
CREATE TABLE IF NOT EXISTS beta_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anonymized_user_id TEXT NOT NULL, -- First 8 + last 4 chars of user ID
  goal_id UUID REFERENCES goals(id) ON DELETE CASCADE,
  run_id UUID REFERENCES execution_runs(id) ON DELETE CASCADE,
  event_kind TEXT NOT NULL,
  message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_beta_interactions_user ON beta_interactions(anonymized_user_id);
CREATE INDEX IF NOT EXISTS idx_beta_interactions_goal ON beta_interactions(goal_id);
CREATE INDEX IF NOT EXISTS idx_beta_interactions_created ON beta_interactions(created_at);

-- Beta telemetry (Phase 2)
CREATE TABLE IF NOT EXISTS beta_telemetry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anonymized_user_id TEXT NOT NULL,
  goal_id UUID REFERENCES goals(id) ON DELETE CASCADE,
  run_id UUID REFERENCES execution_runs(id) ON DELETE CASCADE,
  
  -- Telemetry metrics
  time_to_first_hesitation_seconds INTEGER, -- Time until approval/STOP/idle
  time_between_user_messages_seconds INTEGER,
  stop_all_count INTEGER DEFAULT 0,
  resumed_runs_count INTEGER DEFAULT 0,
  repeated_instructions_count INTEGER DEFAULT 0,
  day_2_return BOOLEAN DEFAULT FALSE,
  responsibilities_delegated INTEGER DEFAULT 0,
  
  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_beta_telemetry_user ON beta_telemetry(anonymized_user_id);
CREATE INDEX IF NOT EXISTS idx_beta_telemetry_goal ON beta_telemetry(goal_id);
CREATE INDEX IF NOT EXISTS idx_beta_telemetry_created ON beta_telemetry(created_at);

-- Outcome verification (Phase 3)
ALTER TABLE goals ADD COLUMN IF NOT EXISTS outcome_status TEXT CHECK (outcome_status IN ('success', 'partial', 'blocked', 'failed', 'pending'));
ALTER TABLE goals ADD COLUMN IF NOT EXISTS outcome_verified_at TIMESTAMPTZ;
ALTER TABLE goals ADD COLUMN IF NOT EXISTS outcome_notes TEXT;

CREATE INDEX IF NOT EXISTS idx_goals_outcome_status ON goals(outcome_status);



-- ============================================

-- Migration: 025_cache_table.sql
-- Cache table for performance optimization
-- PHASE 3: Caching & Deduping

CREATE TABLE IF NOT EXISTS cache_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast lookups and cleanup
CREATE INDEX IF NOT EXISTS idx_cache_entries_key ON cache_entries(key);
CREATE INDEX IF NOT EXISTS idx_cache_entries_expires_at ON cache_entries(expires_at);

-- Function to clean up expired entries (can be called periodically)
CREATE OR REPLACE FUNCTION cleanup_expired_cache()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM cache_entries WHERE expires_at < NOW();
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Optional: Create a scheduled job to clean up expired entries
-- This would require pg_cron extension
-- SELECT cron.schedule('cleanup-cache', '0 * * * *', 'SELECT cleanup_expired_cache()');



-- ============================================

-- Migration: 025_intelligence_reliability.sql
-- Intelligence Reliability Tables
-- Stores user calibration, learned rules, and feedback

-- User Calibration
CREATE TABLE IF NOT EXISTS user_calibration (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  acceptance_rate NUMERIC(3, 2) DEFAULT 0.8,
  correction_rate NUMERIC(3, 2) DEFAULT 0.1,
  intent_correction_rate NUMERIC(3, 2) DEFAULT 0.05,
  preferred_verbosity TEXT DEFAULT 'medium' CHECK (preferred_verbosity IN ('concise', 'medium', 'detailed')),
  preferred_initiative TEXT DEFAULT 'balanced' CHECK (preferred_initiative IN ('conservative', 'balanced', 'proactive')),
  clarification_threshold NUMERIC(3, 2) DEFAULT 0.75,
  inference_threshold NUMERIC(3, 2) DEFAULT 0.7,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Learned Rules (from error learning)
CREATE TABLE IF NOT EXISTS learned_rules (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES auth.users(id) ON DELETE CASCADE,
  error_type TEXT NOT NULL,
  trigger_pattern TEXT NOT NULL,
  correction TEXT,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('routing', 'inference', 'quality', 'clarification')),
  rule_condition TEXT NOT NULL,
  rule_action TEXT NOT NULL,
  domain TEXT,
  applied BOOLEAN DEFAULT false,
  success_rate NUMERIC(3, 2) DEFAULT 0.5,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Feedback
CREATE TABLE IF NOT EXISTS user_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT REFERENCES auth.users(id) ON DELETE CASCADE,
  run_id TEXT,
  message TEXT NOT NULL,
  response TEXT NOT NULL,
  rating TEXT NOT NULL CHECK (rating IN ('positive', 'negative')),
  feedback_text TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add confidence score to conversation_turns (if not exists)
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'conversation_turns' AND column_name = 'confidence_score'
  ) THEN
    ALTER TABLE conversation_turns 
    ADD COLUMN confidence_score NUMERIC(3, 2),
    ADD COLUMN confidence_level TEXT,
    ADD COLUMN confidence_breakdown JSONB;
  END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_learned_rules_user_id ON learned_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_learned_rules_applied ON learned_rules(applied, success_rate);
CREATE INDEX IF NOT EXISTS idx_user_feedback_user_id ON user_feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_created_at ON user_feedback(created_at);



-- ============================================

-- Migration: 026_connector_marketplace.sql
-- Connector Marketplace Tables

-- API Key Connections
CREATE TABLE IF NOT EXISTS api_key_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'hubspot', 'pipedrive', 'salesforce', 'jira', 'asana'
  api_key TEXT NOT NULL, -- Encrypted in production
  base_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, provider)
);

-- Connector Proofs (for all connector types)
CREATE TABLE IF NOT EXISTS connector_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_id TEXT NOT NULL,
  action_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload JSONB NOT NULL,
  result JSONB,
  external_id TEXT,
  external_link TEXT,
  screenshot TEXT, -- Base64 encoded
  error TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(action_id)
);

-- Connector Status (tracking)
CREATE TABLE IF NOT EXISTS connector_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('connected', 'disconnected', 'error', 'expired')),
  last_check TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, connector_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_api_key_connections_user ON api_key_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_connector_proofs_user ON connector_proofs(user_id);
CREATE INDEX IF NOT EXISTS idx_connector_proofs_action ON connector_proofs(action_id);
CREATE INDEX IF NOT EXISTS idx_connector_status_user ON connector_status(user_id);

-- RLS Policies
ALTER TABLE api_key_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own API key connections"
  ON api_key_connections FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view own connector proofs"
  ON connector_proofs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view own connector status"
  ON connector_status FOR SELECT
  USING (auth.uid()::text = user_id);



-- ============================================

-- Migration: 027_proof_compliance.sql
-- Proof & Compliance Tables

-- Action Approvals
CREATE TABLE IF NOT EXISTS action_approvals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload JSONB NOT NULL,
  approved BOOLEAN DEFAULT false,
  approved_at TIMESTAMPTZ,
  approved_by TEXT, -- User ID who approved
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(action_id)
);

-- Proof Bundles
CREATE TABLE IF NOT EXISTS proof_bundles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bundle JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Compliance Settings
CREATE TABLE IF NOT EXISTS user_compliance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'safe' CHECK (mode IN ('safe', 'power')),
  approval_required BOOLEAN DEFAULT true,
  rate_limits JSONB DEFAULT '{"emailsPerDay": 50, "actionsPerHour": 20}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_action_approvals_user ON action_approvals(user_id);
CREATE INDEX IF NOT EXISTS idx_action_approvals_action ON action_approvals(action_id);
CREATE INDEX IF NOT EXISTS idx_proof_bundles_user ON proof_bundles(user_id);
CREATE INDEX IF NOT EXISTS idx_proof_bundles_created ON proof_bundles(created_at);

-- RLS Policies
ALTER TABLE action_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_compliance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own approvals"
  ON action_approvals FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view own proof bundles"
  ON proof_bundles FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage own compliance"
  ON user_compliance FOR ALL
  USING (auth.uid()::text = user_id);



-- ============================================

-- Migration: 028_proof_enforcement.sql
-- Proof Enforcement Tables

-- Verification Requests
CREATE TABLE IF NOT EXISTS verification_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'failed')),
  verified_at TIMESTAMPTZ,
  user_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add incomplete status to execution_steps
ALTER TABLE execution_steps ADD COLUMN IF NOT EXISTS incomplete BOOLEAN DEFAULT false;
ALTER TABLE execution_steps ADD COLUMN IF NOT EXISTS verification_required BOOLEAN DEFAULT false;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_verification_requests_user ON verification_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_action ON verification_requests(action_id);
CREATE INDEX IF NOT EXISTS idx_verification_requests_status ON verification_requests(status);

-- RLS Policies
ALTER TABLE verification_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own verification requests"
  ON verification_requests FOR ALL
  USING (auth.uid()::text = user_id);



-- ============================================

-- Migration: 029_watchdogs.sql
-- Watchdog Tables

-- Recovery Reports
CREATE TABLE IF NOT EXISTS recovery_reports (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  report TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add retry_count to execution_steps
ALTER TABLE execution_steps ADD COLUMN IF NOT EXISTS retry_count INTEGER DEFAULT 0;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_recovery_reports_run ON recovery_reports(run_id);
CREATE INDEX IF NOT EXISTS idx_recovery_reports_user ON recovery_reports(user_id);

-- RLS Policies
ALTER TABLE recovery_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own recovery reports"
  ON recovery_reports FOR SELECT
  USING (auth.uid()::text = user_id);



-- ============================================

-- Migration: 030_failure_budget.sql
-- Failure Budget & Incident Mode Tables

-- Connector Incidents
CREATE TABLE IF NOT EXISTS connector_incidents (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL,
  action TEXT NOT NULL,
  error TEXT NOT NULL,
  stack_trace TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Circuit Breakers
CREATE TABLE IF NOT EXISTS circuit_breakers (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL,
  tripped BOOLEAN DEFAULT false,
  tripped_at TIMESTAMPTZ,
  reset_at TIMESTAMPTZ,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(connector_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_connector_incidents_connector ON connector_incidents(connector_id);
CREATE INDEX IF NOT EXISTS idx_connector_incidents_created ON connector_incidents(created_at);
CREATE INDEX IF NOT EXISTS idx_circuit_breakers_connector ON circuit_breakers(connector_id);
CREATE INDEX IF NOT EXISTS idx_circuit_breakers_tripped ON circuit_breakers(tripped);

-- RLS Policies
ALTER TABLE connector_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE circuit_breakers ENABLE ROW LEVEL SECURITY;

-- Incidents are system-level, no user RLS needed
CREATE POLICY "System can manage incidents"
  ON connector_incidents FOR ALL
  USING (true);

CREATE POLICY "System can manage circuit breakers"
  ON circuit_breakers FOR ALL
  USING (true);



-- ============================================

-- Migration: 031_self_improvement.sql
-- Self-Improvement Loop Tables
-- Supports user feedback, error learning, and rule generation

-- User feedback table
CREATE TABLE IF NOT EXISTS user_feedback (
  id TEXT PRIMARY KEY,
  message_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  feedback TEXT NOT NULL CHECK (feedback IN ('positive', 'negative')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT fk_user_feedback_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_feedback_user_id ON user_feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_message_id ON user_feedback(message_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_created_at ON user_feedback(created_at);

-- Learned rules table
CREATE TABLE IF NOT EXISTS learned_rules (
  id TEXT PRIMARY KEY,
  user_id TEXT, -- NULL = global rule, TEXT = user-specific rule
  pattern TEXT NOT NULL, -- Pattern to match (e.g., "contains 'send' and mode is THINK")
  correction TEXT NOT NULL, -- What to do instead (e.g., "route to EXECUTE")
  error_type TEXT NOT NULL, -- Type of error this fixes
  confidence NUMERIC NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_applied_at TIMESTAMPTZ,
  application_count INTEGER NOT NULL DEFAULT 0,
  
  CONSTRAINT fk_learned_rules_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_learned_rules_user_id ON learned_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_learned_rules_error_type ON learned_rules(error_type);
CREATE INDEX IF NOT EXISTS idx_learned_rules_confidence ON learned_rules(confidence DESC);
CREATE INDEX IF NOT EXISTS idx_learned_rules_created_at ON learned_rules(created_at);

-- Error classification table
CREATE TABLE IF NOT EXISTS error_classifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  error_type TEXT NOT NULL,
  error_message TEXT NOT NULL,
  context JSONB, -- Additional context about the error
  classification TEXT, -- How the error was classified
  learned_rule_id TEXT, -- Rule generated from this error (if any)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT fk_error_classifications_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT fk_error_classifications_rule FOREIGN KEY (learned_rule_id) REFERENCES learned_rules(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_error_classifications_user_id ON error_classifications(user_id);
CREATE INDEX IF NOT EXISTS idx_error_classifications_error_type ON error_classifications(error_type);
CREATE INDEX IF NOT EXISTS idx_error_classifications_created_at ON error_classifications(created_at);

-- RLS Policies
ALTER TABLE user_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE learned_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE error_classifications ENABLE ROW LEVEL SECURITY;

-- User feedback policies
CREATE POLICY "Users can view their own feedback"
  ON user_feedback FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own feedback"
  ON user_feedback FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Learned rules policies
CREATE POLICY "Users can view global rules and their own rules"
  ON learned_rules FOR SELECT
  USING (user_id IS NULL OR auth.uid()::text = user_id);

CREATE POLICY "System can insert rules"
  ON learned_rules FOR INSERT
  WITH CHECK (true); -- System can create rules

CREATE POLICY "System can update rules"
  ON learned_rules FOR UPDATE
  USING (true); -- System can update rules

-- Error classifications policies
CREATE POLICY "Users can view their own error classifications"
  ON error_classifications FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "System can insert error classifications"
  ON error_classifications FOR INSERT
  WITH CHECK (true); -- System can log errors

-- Comments
COMMENT ON TABLE user_feedback IS 'Stores user feedback (positive/negative) for messages';
COMMENT ON TABLE learned_rules IS 'Stores learned rules from errors and feedback';
COMMENT ON TABLE error_classifications IS 'Stores classified errors for learning';



-- ============================================

-- Migration: 032_persona_continuity.sql
-- Persona Continuity Layer
-- PHASE A: Cognitive Parity (ChatGPT++)

CREATE TABLE IF NOT EXISTS persona_preferences (
  user_id TEXT PRIMARY KEY,
  tone TEXT CHECK (tone IN ('professional', 'casual', 'friendly', 'formal', 'conversational')),
  verbosity TEXT CHECK (verbosity IN ('concise', 'normal', 'detailed')),
  style TEXT CHECK (style IN ('direct', 'narrative', 'analytical', 'creative')),
  preferences JSONB DEFAULT '{}',
  domain_preferences JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  CONSTRAINT fk_persona_preferences_user FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_persona_preferences_user_id ON persona_preferences(user_id);
CREATE INDEX IF NOT EXISTS idx_persona_preferences_updated_at ON persona_preferences(updated_at);

-- RLS Policies
ALTER TABLE persona_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own persona preferences"
  ON persona_preferences FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own persona preferences"
  ON persona_preferences FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own persona preferences"
  ON persona_preferences FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

COMMENT ON TABLE persona_preferences IS 'Stores user persona preferences (tone, style, verbosity) for continuity across conversations';



-- ============================================

-- Migration: 033_evaluation_reports.sql
-- Evaluation Reports Table
-- PHASE H: Quality & Self-Improvement

CREATE TABLE IF NOT EXISTS evaluation_reports (
  id TEXT PRIMARY KEY,
  total_prompts INTEGER NOT NULL,
  passed INTEGER NOT NULL,
  failed INTEGER NOT NULL,
  pass_rate NUMERIC NOT NULL CHECK (pass_rate >= 0 AND pass_rate <= 1),
  category_breakdown JSONB DEFAULT '{}',
  degradation_alerts TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evaluation_reports_created_at ON evaluation_reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_evaluation_reports_pass_rate ON evaluation_reports(pass_rate);

-- RLS Policies
ALTER TABLE evaluation_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can insert evaluation reports"
  ON evaluation_reports FOR INSERT
  WITH CHECK (true); -- System can create reports

CREATE POLICY "Users can view evaluation reports"
  ON evaluation_reports FOR SELECT
  USING (true); -- Public read access

COMMENT ON TABLE evaluation_reports IS 'Stores evaluation suite results for quality monitoring';



-- ============================================

-- Migration: 034_user_capability_model.sql
-- User Capability Model
-- PHASE 2: Adaptive User Model

CREATE TABLE IF NOT EXISTS user_capability_model (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Verbosity preference
  verbosity_preference TEXT DEFAULT 'medium' CHECK (verbosity_preference IN ('low', 'medium', 'high')),
  verbosity_confidence NUMERIC(3, 2) DEFAULT 0.3 CHECK (verbosity_confidence >= 0 AND verbosity_confidence <= 1),
  
  -- Risk tolerance
  risk_tolerance TEXT DEFAULT 'medium' CHECK (risk_tolerance IN ('low', 'medium', 'high')),
  risk_tolerance_confidence NUMERIC(3, 2) DEFAULT 0.3 CHECK (risk_tolerance_confidence >= 0 AND risk_tolerance_confidence <= 1),
  
  -- Correction frequency (0-1, where 1 = very frequent corrections)
  correction_frequency NUMERIC(3, 2) DEFAULT 0.1 CHECK (correction_frequency >= 0 AND correction_frequency <= 1),
  correction_frequency_confidence NUMERIC(3, 2) DEFAULT 0.3 CHECK (correction_frequency_confidence >= 0 AND correction_frequency_confidence <= 1),
  
  -- Decisiveness
  decisiveness TEXT DEFAULT 'medium' CHECK (decisiveness IN ('low', 'medium', 'high')),
  decisiveness_confidence NUMERIC(3, 2) DEFAULT 0.3 CHECK (decisiveness_confidence >= 0 AND decisiveness_confidence <= 1),
  
  -- Derived metrics
  average_response_time NUMERIC(10, 2), -- seconds
  average_correction_delay NUMERIC(10, 2), -- seconds
  
  -- Metadata
  interaction_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_capability_model_user_id ON user_capability_model(user_id);
CREATE INDEX IF NOT EXISTS idx_user_capability_model_updated_at ON user_capability_model(updated_at);

-- RLS Policies
ALTER TABLE user_capability_model ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own capability model"
  ON user_capability_model FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own capability model"
  ON user_capability_model FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own capability model"
  ON user_capability_model FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_user_capability_model_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_user_capability_model_updated_at ON user_capability_model;
CREATE TRIGGER update_user_capability_model_updated_at
  BEFORE UPDATE ON user_capability_model
  FOR EACH ROW
  EXECUTE FUNCTION update_user_capability_model_updated_at();

COMMENT ON TABLE user_capability_model IS 'Stores adaptive user capability model (verbosity, risk tolerance, correction frequency, decisiveness) for personalizing system behavior';



-- ============================================

-- Migration: 035_user_autonomy_preferences.sql
-- User Autonomy Preferences
-- PHASE 6: Autonomy Modes

CREATE TABLE IF NOT EXISTS user_autonomy_preferences (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  autonomy_mode TEXT NOT NULL DEFAULT 'advise' CHECK (autonomy_mode IN ('advise', 'prepare', 'execute_with_me', 'execute_for_me')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_autonomy_preferences_user_id ON user_autonomy_preferences(user_id);
CREATE INDEX IF NOT EXISTS idx_user_autonomy_preferences_updated_at ON user_autonomy_preferences(updated_at);

-- RLS Policies
ALTER TABLE user_autonomy_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own autonomy preferences"
  ON user_autonomy_preferences FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own autonomy preferences"
  ON user_autonomy_preferences FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own autonomy preferences"
  ON user_autonomy_preferences FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_user_autonomy_preferences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_user_autonomy_preferences_updated_at ON user_autonomy_preferences;
CREATE TRIGGER update_user_autonomy_preferences_updated_at
  BEFORE UPDATE ON user_autonomy_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_user_autonomy_preferences_updated_at();

COMMENT ON TABLE user_autonomy_preferences IS 'Stores user autonomy mode preferences (advise, prepare, execute_with_me, execute_for_me)';



-- ============================================

-- Migration: 036_correction_rules.sql
-- Correction Rules
-- PHASE 7: Correction Learning

CREATE TABLE IF NOT EXISTS correction_rules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  incorrect_assumption TEXT NOT NULL,
  correction TEXT NOT NULL,
  trigger_pattern TEXT NOT NULL,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('routing', 'inference', 'quality', 'clarification', 'mode', 'domain')),
  rule_condition TEXT NOT NULL,
  rule_action TEXT NOT NULL,
  domain TEXT,
  confidence NUMERIC(3, 2) DEFAULT 0.7 CHECK (confidence >= 0 AND confidence <= 1),
  applied_count INTEGER DEFAULT 0,
  success_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_correction_rules_user_id ON correction_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_correction_rules_confidence ON correction_rules(confidence);
CREATE INDEX IF NOT EXISTS idx_correction_rules_trigger_pattern ON correction_rules(trigger_pattern);
CREATE INDEX IF NOT EXISTS idx_correction_rules_rule_type ON correction_rules(rule_type);

-- RLS Policies
ALTER TABLE correction_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own correction rules"
  ON correction_rules FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own correction rules"
  ON correction_rules FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own correction rules"
  ON correction_rules FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_correction_rules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_correction_rules_updated_at ON correction_rules;
CREATE TRIGGER update_correction_rules_updated_at
  BEFORE UPDATE ON correction_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_correction_rules_updated_at();

COMMENT ON TABLE correction_rules IS 'Stores correction rules learned from user corrections to prevent repeating mistakes';



-- ============================================

-- Migration: 037_personal_os.sql
-- Personal OS Tables
-- PHASE 5: Personal OS (Daily Reliance)

-- Personal Commitments
CREATE TABLE IF NOT EXISTS personal_commitments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  due_date TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'overdue', 'cancelled')),
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  category TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Personal Routines
CREATE TABLE IF NOT EXISTS personal_routines (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly')),
  steps TEXT[] DEFAULT '{}',
  enabled BOOLEAN DEFAULT true,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_personal_commitments_user_id ON personal_commitments(user_id);
CREATE INDEX IF NOT EXISTS idx_personal_commitments_status ON personal_commitments(status);
CREATE INDEX IF NOT EXISTS idx_personal_commitments_due_date ON personal_commitments(due_date);
CREATE INDEX IF NOT EXISTS idx_personal_routines_user_id ON personal_routines(user_id);
CREATE INDEX IF NOT EXISTS idx_personal_routines_next_run_at ON personal_routines(next_run_at);

-- RLS Policies
ALTER TABLE personal_commitments ENABLE ROW LEVEL SECURITY;
ALTER TABLE personal_routines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own commitments"
  ON personal_commitments FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage their own commitments"
  ON personal_commitments FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own routines"
  ON personal_routines FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage their own routines"
  ON personal_routines FOR ALL
  USING (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_personal_os_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_personal_commitments_updated_at ON personal_commitments;
CREATE TRIGGER update_personal_commitments_updated_at
  BEFORE UPDATE ON personal_commitments
  FOR EACH ROW
  EXECUTE FUNCTION update_personal_os_updated_at();

DROP TRIGGER IF EXISTS update_personal_routines_updated_at ON personal_routines;
CREATE TRIGGER update_personal_routines_updated_at
  BEFORE UPDATE ON personal_routines
  FOR EACH ROW
  EXECUTE FUNCTION update_personal_os_updated_at();

COMMENT ON TABLE personal_commitments IS 'Stores user commitments ("I''ll do X by Friday") for daily plate and check-ins';
COMMENT ON TABLE personal_routines IS 'Stores user routines (daily/weekly/monthly) for autopilot execution';



-- ============================================

-- Migration: 038_voice_dna.sql
-- Voice DNA Tables
-- PHASE 6: Style & Voice DNA

-- Voice Profiles
CREATE TABLE IF NOT EXISTS voice_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('personal', 'brand', 'custom')),
  tone TEXT NOT NULL CHECK (tone IN ('formal', 'casual', 'professional', 'friendly', 'authoritative', 'conversational')),
  formality NUMERIC(3, 2) DEFAULT 0.5 CHECK (formality >= 0 AND formality <= 1),
  average_length TEXT CHECK (average_length IN ('short', 'medium', 'long')),
  rhythm TEXT CHECK (rhythm IN ('fast', 'moderate', 'deliberate')),
  sentence_structure TEXT CHECK (sentence_structure IN ('simple', 'moderate', 'complex')),
  vocabulary TEXT CHECK (vocabulary IN ('simple', 'moderate', 'sophisticated')),
  punctuation TEXT CHECK (punctuation IN ('minimal', 'standard', 'liberal')),
  use_of_emojis TEXT CHECK (use_of_emojis IN ('none', 'rare', 'occasional', 'frequent')),
  use_of_contractions TEXT CHECK (use_of_contractions IN ('never', 'rare', 'sometimes', 'always')),
  active_voice NUMERIC(3, 2) DEFAULT 0.7 CHECK (active_voice >= 0 AND active_voice <= 1),
  examples TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Writing Samples
CREATE TABLE IF NOT EXISTS writing_samples (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  voice_profile_id TEXT REFERENCES voice_profiles(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  source TEXT, -- e.g., "email", "blog_post", "social_media"
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voice_profiles_user_id ON voice_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_voice_profiles_type ON voice_profiles(type);
CREATE INDEX IF NOT EXISTS idx_writing_samples_user_id ON writing_samples(user_id);
CREATE INDEX IF NOT EXISTS idx_writing_samples_voice_profile_id ON writing_samples(voice_profile_id);

-- RLS Policies
ALTER TABLE voice_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE writing_samples ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own voice profiles"
  ON voice_profiles FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage their own voice profiles"
  ON voice_profiles FOR ALL
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own writing samples"
  ON writing_samples FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can manage their own writing samples"
  ON writing_samples FOR ALL
  USING (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_voice_profile_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_voice_profiles_updated_at ON voice_profiles;
CREATE TRIGGER update_voice_profiles_updated_at
  BEFORE UPDATE ON voice_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_voice_profile_updated_at();

COMMENT ON TABLE voice_profiles IS 'Stores user voice profiles (personal, brand, custom) for consistent writing style';
COMMENT ON TABLE writing_samples IS 'Stores writing samples used to create voice profiles';



-- ============================================

-- Migration: 039_team_os.sql
-- Team OS Tables
-- PHASE 11: Team OS (Enterprise Moat)

-- Teams
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Team Members
CREATE TABLE IF NOT EXISTS team_members (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  permissions TEXT[] DEFAULT '{}',
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(team_id, user_id)
);

-- Shared Responsibilities
CREATE TABLE IF NOT EXISTS shared_responsibilities (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  assigned_to TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'blocked')),
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Approval Chains
CREATE TABLE IF NOT EXISTS approval_chains (
  id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  steps JSONB NOT NULL, -- Array of ApprovalStep
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Approval Requests
CREATE TABLE IF NOT EXISTS approval_requests (
  id TEXT PRIMARY KEY,
  approval_chain_id TEXT NOT NULL REFERENCES approval_chains(id) ON DELETE CASCADE,
  run_id TEXT NOT NULL,
  requested_by TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  current_step INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  steps JSONB NOT NULL, -- Array of ApprovalStepStatus
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Org Memory (SOPs, Playbooks, Templates, Knowledge)
CREATE TABLE IF NOT EXISTS org_memory (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('sop', 'playbook', 'template', 'knowledge')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  tags TEXT[] DEFAULT '{}',
  created_by TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  usage_count INTEGER DEFAULT 0
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL,
  team_id TEXT REFERENCES teams(id) ON DELETE SET NULL,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  details JSONB DEFAULT '{}',
  timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_teams_organization_id ON teams(organization_id);
CREATE INDEX IF NOT EXISTS idx_team_members_team_id ON team_members(team_id);
CREATE INDEX IF NOT EXISTS idx_team_members_user_id ON team_members(user_id);
CREATE INDEX IF NOT EXISTS idx_shared_responsibilities_team_id ON shared_responsibilities(team_id);
CREATE INDEX IF NOT EXISTS idx_shared_responsibilities_assigned_to ON shared_responsibilities(assigned_to);
CREATE INDEX IF NOT EXISTS idx_approval_chains_team_id ON approval_chains(team_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_chain_id ON approval_requests(approval_chain_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_run_id ON approval_requests(run_id);
CREATE INDEX IF NOT EXISTS idx_org_memory_organization_id ON org_memory(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_memory_type ON org_memory(type);
CREATE INDEX IF NOT EXISTS idx_audit_logs_organization_id ON audit_logs(organization_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_timestamp ON audit_logs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_team_id ON audit_logs(team_id);

-- RLS Policies
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_chains ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Teams: Users can view teams in their organization
CREATE POLICY "Users can view teams in their organization"
  ON teams FOR SELECT
  USING (true); -- Would need organization membership check

-- Team Members: Users can view members of teams they belong to
CREATE POLICY "Users can view team members"
  ON team_members FOR SELECT
  USING (
    auth.uid()::text = user_id OR
    EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.team_id = team_members.team_id
      AND tm.user_id = auth.uid()::text
    )
  );

-- Shared Responsibilities: Team members can view responsibilities
CREATE POLICY "Team members can view shared responsibilities"
  ON shared_responsibilities FOR SELECT
  USING (
    auth.uid()::text = assigned_to OR
    EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.team_id = shared_responsibilities.team_id
      AND tm.user_id = auth.uid()::text
    )
  );

-- Approval Chains: Team admins can manage
CREATE POLICY "Team admins can manage approval chains"
  ON approval_chains FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.team_id = approval_chains.team_id
      AND tm.user_id = auth.uid()::text
      AND tm.role IN ('owner', 'admin')
    )
  );

-- Approval Requests: Requesters and approvers can view
CREATE POLICY "Users can view relevant approval requests"
  ON approval_requests FOR SELECT
  USING (
    auth.uid()::text = requested_by OR
    EXISTS (
      SELECT 1 FROM approval_chains ac
      JOIN team_members tm ON tm.team_id = ac.team_id
      WHERE ac.id = approval_requests.approval_chain_id
      AND tm.user_id = auth.uid()::text
    )
  );

-- Org Memory: Organization members can view
CREATE POLICY "Organization members can view org memory"
  ON org_memory FOR SELECT
  USING (true); -- Would need organization membership check

-- Audit Logs: Organization admins can view
CREATE POLICY "Organization admins can view audit logs"
  ON audit_logs FOR SELECT
  USING (true); -- Would need organization admin check

-- Triggers
CREATE OR REPLACE FUNCTION update_teams_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_teams_updated_at ON teams;
CREATE TRIGGER update_teams_updated_at
  BEFORE UPDATE ON teams
  FOR EACH ROW
  EXECUTE FUNCTION update_teams_updated_at();

CREATE OR REPLACE FUNCTION update_org_memory_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_org_memory_updated_at ON org_memory;
CREATE TRIGGER update_org_memory_updated_at
  BEFORE UPDATE ON org_memory
  FOR EACH ROW
  EXECUTE FUNCTION update_org_memory_updated_at();

COMMENT ON TABLE teams IS 'Teams within organizations for shared responsibilities';
COMMENT ON TABLE team_members IS 'Members of teams with roles and permissions';
COMMENT ON TABLE shared_responsibilities IS 'Shared responsibilities assigned to team members';
COMMENT ON TABLE approval_chains IS 'Approval workflows for team actions';
COMMENT ON TABLE approval_requests IS 'Approval requests following approval chains';
COMMENT ON TABLE org_memory IS 'Organizational memory: SOPs, playbooks, templates, knowledge';
COMMENT ON TABLE audit_logs IS 'Audit trail for all team and organization actions';



-- ============================================

-- Migration: 040_marketplace.sql
-- Marketplace & Ecosystem Tables
-- PHASE 12: Marketplace & Ecosystem

-- Marketplace Packs
CREATE TABLE IF NOT EXISTS marketplace_packs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('connector', 'workflow', 'template', 'integration')),
  author_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0.0',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'approved', 'rejected', 'published', 'deprecated')),
  verification TEXT NOT NULL DEFAULT 'unverified' CHECK (verification IN ('verified', 'community', 'unverified')),
  category TEXT,
  tags TEXT[] DEFAULT '{}',
  icon TEXT,
  documentation TEXT,
  code TEXT, -- Pack definition/code
  config JSONB, -- Configuration schema
  price INTEGER, -- In cents
  revenue_share NUMERIC(5, 2) DEFAULT 70.00, -- Percentage (0-100)
  download_count INTEGER DEFAULT 0,
  rating NUMERIC(3, 1) DEFAULT 0.0 CHECK (rating >= 0 AND rating <= 5),
  review_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  published_at TIMESTAMPTZ
);

-- Pack Reviews
CREATE TABLE IF NOT EXISTS pack_reviews (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pack_id, user_id) -- One review per user per pack
);

-- Pack Installations
CREATE TABLE IF NOT EXISTS pack_installations (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  installed_at TIMESTAMPTZ DEFAULT NOW(),
  version TEXT NOT NULL,
  config JSONB,
  UNIQUE(pack_id, user_id) -- One installation per user per pack
);

-- Revenue Shares
CREATE TABLE IF NOT EXISTS revenue_shares (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL, -- In cents
  period TEXT NOT NULL, -- e.g., "2024-01"
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_status ON marketplace_packs(status);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_verification ON marketplace_packs(verification);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_type ON marketplace_packs(type);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_category ON marketplace_packs(category);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_author_id ON marketplace_packs(author_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_download_count ON marketplace_packs(download_count DESC);
CREATE INDEX IF NOT EXISTS idx_marketplace_packs_rating ON marketplace_packs(rating DESC);
CREATE INDEX IF NOT EXISTS idx_pack_reviews_pack_id ON pack_reviews(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_reviews_user_id ON pack_reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_pack_installations_pack_id ON pack_installations(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_installations_user_id ON pack_installations(user_id);
CREATE INDEX IF NOT EXISTS idx_revenue_shares_author_id ON revenue_shares(author_id);
CREATE INDEX IF NOT EXISTS idx_revenue_shares_period ON revenue_shares(period);
CREATE INDEX IF NOT EXISTS idx_revenue_shares_status ON revenue_shares(status);

-- RLS Policies
ALTER TABLE marketplace_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE pack_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE pack_installations ENABLE ROW LEVEL SECURITY;
ALTER TABLE revenue_shares ENABLE ROW LEVEL SECURITY;

-- Marketplace Packs: Anyone can view published packs, authors can manage their own
CREATE POLICY "Anyone can view published packs"
  ON marketplace_packs FOR SELECT
  USING (status = 'published');

CREATE POLICY "Authors can manage their own packs"
  ON marketplace_packs FOR ALL
  USING (auth.uid()::text = author_id);

-- Pack Reviews: Anyone can view, users can create their own
CREATE POLICY "Anyone can view pack reviews"
  ON pack_reviews FOR SELECT
  USING (true);

CREATE POLICY "Users can create their own reviews"
  ON pack_reviews FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own reviews"
  ON pack_reviews FOR UPDATE
  USING (auth.uid()::text = user_id);

-- Pack Installations: Users can view and manage their own
CREATE POLICY "Users can view their own installations"
  ON pack_installations FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can install packs"
  ON pack_installations FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can uninstall their packs"
  ON pack_installations FOR DELETE
  USING (auth.uid()::text = user_id);

-- Revenue Shares: Authors can view their own
CREATE POLICY "Authors can view their own revenue shares"
  ON revenue_shares FOR SELECT
  USING (auth.uid()::text = author_id);

-- Triggers
CREATE OR REPLACE FUNCTION update_marketplace_packs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_marketplace_packs_updated_at ON marketplace_packs;
CREATE TRIGGER update_marketplace_packs_updated_at
  BEFORE UPDATE ON marketplace_packs
  FOR EACH ROW
  EXECUTE FUNCTION update_marketplace_packs_updated_at();

-- Set published_at when status changes to published
CREATE OR REPLACE FUNCTION set_published_at()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'published' AND OLD.status != 'published' THEN
    NEW.published_at = NOW();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_published_at ON marketplace_packs;
CREATE TRIGGER set_published_at
  BEFORE UPDATE ON marketplace_packs
  FOR EACH ROW
  EXECUTE FUNCTION set_published_at();

COMMENT ON TABLE marketplace_packs IS 'Marketplace packs (connectors, workflows, templates, integrations)';
COMMENT ON TABLE pack_reviews IS 'User reviews and ratings for packs';
COMMENT ON TABLE pack_installations IS 'User installations of marketplace packs';
COMMENT ON TABLE revenue_shares IS 'Revenue share tracking for paid packs';



-- ============================================

-- Migration: 041_distribution_engine.sql
-- Distribution Engine Tables
-- PHASE 14: Distribution Engine

-- Outcome Receipts
CREATE TABLE IF NOT EXISTS outcome_receipts (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task TEXT NOT NULL,
  outcome TEXT NOT NULL,
  time_saved INTEGER NOT NULL, -- minutes
  actions_completed INTEGER NOT NULL,
  proof_bundle JSONB,
  shareable_url TEXT NOT NULL,
  public_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Public Proof Pages
CREATE TABLE IF NOT EXISTS public_proof_pages (
  id TEXT PRIMARY KEY,
  receipt_id TEXT NOT NULL REFERENCES outcome_receipts(id) ON DELETE CASCADE,
  public_slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT,
  outcome TEXT NOT NULL,
  time_saved INTEGER NOT NULL,
  actions_completed INTEGER NOT NULL,
  proof_bundle JSONB,
  view_count INTEGER DEFAULT 0,
  share_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Referrals
CREATE TABLE IF NOT EXISTS referrals (
  id TEXT PRIMARY KEY,
  referrer_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_id TEXT REFERENCES auth.users(id) ON DELETE SET NULL,
  referral_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'expired')),
  reward JSONB, -- { type, amount, description }
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_outcome_receipts_user_id ON outcome_receipts(user_id);
CREATE INDEX IF NOT EXISTS idx_outcome_receipts_run_id ON outcome_receipts(run_id);
CREATE INDEX IF NOT EXISTS idx_outcome_receipts_created_at ON outcome_receipts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_public_proof_pages_slug ON public_proof_pages(public_slug);
CREATE INDEX IF NOT EXISTS idx_public_proof_pages_view_count ON public_proof_pages(view_count DESC);
CREATE INDEX IF NOT EXISTS idx_public_proof_pages_share_count ON public_proof_pages(share_count DESC);
CREATE INDEX IF NOT EXISTS idx_referrals_referrer_id ON referrals(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referrals_referral_code ON referrals(referral_code);
CREATE INDEX IF NOT EXISTS idx_referrals_status ON referrals(status);

-- RLS Policies
ALTER TABLE outcome_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public_proof_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE referrals ENABLE ROW LEVEL SECURITY;

-- Outcome Receipts: Users can view their own receipts
CREATE POLICY "Users can view their own receipts"
  ON outcome_receipts FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own receipts"
  ON outcome_receipts FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Public Proof Pages: Anyone can view (public)
CREATE POLICY "Anyone can view public proof pages"
  ON public_proof_pages FOR SELECT
  USING (true);

-- Referrals: Users can view their own referrals
CREATE POLICY "Users can view their own referrals"
  ON referrals FOR SELECT
  USING (auth.uid()::text = referrer_id OR auth.uid()::text = referred_id);

CREATE POLICY "Users can create their own referrals"
  ON referrals FOR INSERT
  WITH CHECK (auth.uid()::text = referrer_id);

-- Function to increment share count
CREATE OR REPLACE FUNCTION increment_share_count(page_slug TEXT)
RETURNS void AS $$
BEGIN
  UPDATE public_proof_pages
  SET share_count = share_count + 1
  WHERE public_slug = page_slug;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE outcome_receipts IS 'Shareable outcome receipts with time saved metrics';
COMMENT ON TABLE public_proof_pages IS 'Public proof pages for viral sharing';
COMMENT ON TABLE referrals IS 'Referral system for viral growth';



-- ============================================

-- Migration: 042_cost_ledger.sql
-- Cost Ledger Tables
-- PHASE 15: Model Router + Cost Intelligence

-- Cost Ledger
CREATE TABLE IF NOT EXISTS cost_ledger (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  cost NUMERIC(10, 2) NOT NULL, -- in cents
  run_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Preferences (for budget policy and model preference)
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  budget_policy TEXT DEFAULT 'moderate' CHECK (budget_policy IN ('strict', 'moderate', 'unlimited')),
  model_preference TEXT DEFAULT 'balanced' CHECK (model_preference IN ('fast', 'balanced', 'max_quality')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_cost_ledger_user_id ON cost_ledger(user_id);
CREATE INDEX IF NOT EXISTS idx_cost_ledger_created_at ON cost_ledger(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cost_ledger_run_id ON cost_ledger(run_id);
CREATE INDEX IF NOT EXISTS idx_cost_ledger_model ON cost_ledger(model);

-- RLS Policies
ALTER TABLE cost_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own cost ledger"
  ON cost_ledger FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "System can insert cost ledger entries"
  ON cost_ledger FOR INSERT
  WITH CHECK (true); -- System inserts

CREATE POLICY "Users can view their own preferences"
  ON user_preferences FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own preferences"
  ON user_preferences FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own preferences"
  ON user_preferences FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_user_preferences_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_user_preferences_updated_at ON user_preferences;
CREATE TRIGGER update_user_preferences_updated_at
  BEFORE UPDATE ON user_preferences
  FOR EACH ROW
  EXECUTE FUNCTION update_user_preferences_updated_at();

COMMENT ON TABLE cost_ledger IS 'Tracks all LLM usage costs per user for budget management';
COMMENT ON TABLE user_preferences IS 'User preferences for budget policy and model selection';



-- ============================================

-- Migration: 042_credits_ledger.sql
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



-- ============================================

-- Migration: 043_audio_transcripts.sql
-- Audio Transcripts Tables
-- PHASE 16: Multimodal Pipeline (Audio)

-- Audio Transcripts
CREATE TABLE IF NOT EXISTS audio_transcripts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  audio_url TEXT NOT NULL,
  audio_hash TEXT NOT NULL,
  transcript TEXT NOT NULL,
  diarization JSONB,
  summary TEXT,
  action_items JSONB,
  duration NUMERIC(10, 2), -- seconds
  language TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audio Action Items
CREATE TABLE IF NOT EXISTS audio_action_items (
  id TEXT PRIMARY KEY,
  transcript_id TEXT NOT NULL REFERENCES audio_transcripts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  speaker TEXT,
  timestamp NUMERIC(10, 2), -- seconds
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')),
  assigned_to TEXT,
  due_date DATE,
  extracted_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_audio_transcripts_user_id ON audio_transcripts(user_id);
CREATE INDEX IF NOT EXISTS idx_audio_transcripts_created_at ON audio_transcripts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audio_transcripts_audio_hash ON audio_transcripts(audio_hash);
CREATE INDEX IF NOT EXISTS idx_audio_action_items_transcript_id ON audio_action_items(transcript_id);
CREATE INDEX IF NOT EXISTS idx_audio_action_items_user_id ON audio_action_items(user_id);
CREATE INDEX IF NOT EXISTS idx_audio_action_items_priority ON audio_action_items(priority);

-- RLS Policies
ALTER TABLE audio_transcripts ENABLE ROW LEVEL SECURITY;
ALTER TABLE audio_action_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own transcripts"
  ON audio_transcripts FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own transcripts"
  ON audio_transcripts FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own transcripts"
  ON audio_transcripts FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own action items"
  ON audio_action_items FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own action items"
  ON audio_action_items FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Storage bucket for audio uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('audio-uploads', 'audio-uploads', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Users can upload audio files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'audio-uploads' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can view their own audio files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'audio-uploads' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

COMMENT ON TABLE audio_transcripts IS 'Stores audio transcripts with diarization, summary, and action items';
COMMENT ON TABLE audio_action_items IS 'Extracted action items from audio transcripts';



-- ============================================

-- Migration: 043_call_logs.sql
-- Call Logs Table
-- PHASE 1A: Phone calling with Twilio Voice API

CREATE TABLE IF NOT EXISTS call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  run_id UUID REFERENCES execution_runs(id) ON DELETE SET NULL,
  step_id TEXT,
  
  -- Call details
  phone_number TEXT NOT NULL, -- E.164 format
  call_sid TEXT NOT NULL UNIQUE, -- Twilio Call SID
  status TEXT NOT NULL DEFAULT 'initiated', -- initiated, ringing, in-progress, completed, failed, busy, no-answer, canceled
  direction TEXT NOT NULL DEFAULT 'outbound', -- outbound, inbound
  
  -- Timing
  started_at TIMESTAMPTZ,
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration INTEGER, -- seconds
  
  -- Twilio data
  from_number TEXT, -- Twilio phone number used
  recording_url TEXT,
  recording_sid TEXT,
  twiml_url TEXT,
  
  -- Call content
  tts_script TEXT, -- Text-to-speech script used
  dtmf_input TEXT, -- DTMF digits collected
  voicemail_detected BOOLEAN DEFAULT FALSE,
  
  -- Outcome
  disposition TEXT, -- answered, voicemail, busy, no-answer, failed, canceled
  summary TEXT, -- AI-generated call summary
  notes TEXT, -- Manual notes
  
  -- Proof
  proof_bundle JSONB, -- { callSid, recordingUrl, timestamps, screenshots }
  
  -- Metadata
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_logs_user_id ON call_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_goal_id ON call_logs(goal_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_run_id ON call_logs(run_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_call_sid ON call_logs(call_sid);
CREATE INDEX IF NOT EXISTS idx_call_logs_status ON call_logs(status);
CREATE INDEX IF NOT EXISTS idx_call_logs_created_at ON call_logs(created_at DESC);

-- RLS Policies
ALTER TABLE call_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own call logs"
  ON call_logs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own call logs"
  ON call_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own call logs"
  ON call_logs FOR UPDATE
  USING (auth.uid() = user_id);

COMMENT ON TABLE call_logs IS 'Call logs for Twilio Voice API calls with proof bundles';



-- ============================================

-- Migration: 044_call_dispositions.sql
-- Call Dispositions Table
-- PHASE 1A: Manual call outcome capture

CREATE TABLE IF NOT EXISTS call_dispositions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  call_log_id UUID NOT NULL REFERENCES call_logs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Disposition details
  disposition TEXT NOT NULL CHECK (disposition IN (
    'answered', 'voicemail', 'busy', 'no-answer', 'failed', 'canceled',
    'interested', 'not-interested', 'callback-requested', 'wrong-number', 'do-not-call'
  )),
  notes TEXT,
  
  -- Capture method
  captured_by TEXT NOT NULL DEFAULT 'user' CHECK (captured_by IN ('user', 'system', 'ai')),
  captured_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Follow-up
  follow_up_required BOOLEAN DEFAULT FALSE,
  follow_up_date TIMESTAMPTZ,
  follow_up_notes TEXT,
  
  -- Metadata
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_dispositions_call_log_id ON call_dispositions(call_log_id);
CREATE INDEX IF NOT EXISTS idx_call_dispositions_user_id ON call_dispositions(user_id);
CREATE INDEX IF NOT EXISTS idx_call_dispositions_disposition ON call_dispositions(disposition);
CREATE INDEX IF NOT EXISTS idx_call_dispositions_captured_at ON call_dispositions(captured_at DESC);

-- RLS Policies
ALTER TABLE call_dispositions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own call dispositions"
  ON call_dispositions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own call dispositions"
  ON call_dispositions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own call dispositions"
  ON call_dispositions FOR UPDATE
  USING (auth.uid() = user_id);

COMMENT ON TABLE call_dispositions IS 'Call outcome dispositions captured manually or automatically';



-- ============================================

-- Migration: 044_video_processings.sql
-- Video Processings Tables
-- PHASE 17: Multimodal Pipeline (Video)

-- Video Processings
CREATE TABLE IF NOT EXISTS video_processings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  video_url TEXT NOT NULL,
  video_hash TEXT NOT NULL,
  duration NUMERIC(10, 2), -- seconds
  resolution JSONB, -- {width, height}
  format TEXT,
  keyframes JSONB,
  scenes JSONB,
  timeline JSONB,
  sop JSONB,
  risks JSONB,
  summary TEXT,
  keyframes_extracted_at TIMESTAMPTZ,
  sop_extracted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Video Keyframes
CREATE TABLE IF NOT EXISTS video_keyframes (
  id TEXT PRIMARY KEY,
  processing_id TEXT NOT NULL REFERENCES video_processings(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  timestamp NUMERIC(10, 2) NOT NULL, -- seconds
  frame_url TEXT NOT NULL,
  description TEXT,
  thumbnail TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_video_processings_user_id ON video_processings(user_id);
CREATE INDEX IF NOT EXISTS idx_video_processings_created_at ON video_processings(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_processings_video_hash ON video_processings(video_hash);
CREATE INDEX IF NOT EXISTS idx_video_keyframes_processing_id ON video_keyframes(processing_id);
CREATE INDEX IF NOT EXISTS idx_video_keyframes_user_id ON video_keyframes(user_id);
CREATE INDEX IF NOT EXISTS idx_video_keyframes_timestamp ON video_keyframes(timestamp);

-- RLS Policies
ALTER TABLE video_processings ENABLE ROW LEVEL SECURITY;
ALTER TABLE video_keyframes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own video processings"
  ON video_processings FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own video processings"
  ON video_processings FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own video processings"
  ON video_processings FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own keyframes"
  ON video_keyframes FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own keyframes"
  ON video_keyframes FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

-- Storage bucket for video uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('video-uploads', 'video-uploads', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Users can upload video files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'video-uploads' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can view their own video files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'video-uploads' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

COMMENT ON TABLE video_processings IS 'Stores video processing results including keyframes, scenes, timeline, SOP, and risks';
COMMENT ON TABLE video_keyframes IS 'Individual keyframes extracted from videos';



-- ============================================

-- Migration: 045_sandbox_runs.sql
-- Sandbox Runs Tables
-- PHASE 18: Secure Code Sandbox + Verified Outputs

-- Sandbox Runs
CREATE TABLE IF NOT EXISTS sandbox_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  runtime TEXT NOT NULL CHECK (runtime IN ('python', 'node')),
  code TEXT NOT NULL,
  stdin TEXT,
  timeout INTEGER DEFAULT 30, -- seconds
  memory_limit INTEGER DEFAULT 128, -- MB
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'timeout')),
  stdout TEXT,
  stderr TEXT,
  exit_code INTEGER,
  execution_time INTEGER, -- milliseconds
  error TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Sandbox Artifacts
CREATE TABLE IF NOT EXISTS sandbox_artifacts (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES sandbox_runs(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('stdout', 'stderr', 'file', 'log')),
  content TEXT NOT NULL,
  path TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_sandbox_runs_user_id ON sandbox_runs(user_id);
CREATE INDEX IF NOT EXISTS idx_sandbox_runs_created_at ON sandbox_runs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sandbox_runs_status ON sandbox_runs(status);
CREATE INDEX IF NOT EXISTS idx_sandbox_artifacts_run_id ON sandbox_artifacts(run_id);
CREATE INDEX IF NOT EXISTS idx_sandbox_artifacts_type ON sandbox_artifacts(type);

-- RLS Policies
ALTER TABLE sandbox_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE sandbox_artifacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own sandbox runs"
  ON sandbox_runs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own sandbox runs"
  ON sandbox_runs FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own sandbox runs"
  ON sandbox_runs FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own artifacts"
  ON sandbox_artifacts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM sandbox_runs
      WHERE sandbox_runs.id = sandbox_artifacts.run_id
      AND sandbox_runs.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create their own artifacts"
  ON sandbox_artifacts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM sandbox_runs
      WHERE sandbox_runs.id = sandbox_artifacts.run_id
      AND sandbox_runs.user_id = auth.uid()::text
    )
  );

COMMENT ON TABLE sandbox_runs IS 'Stores sandbox code execution runs with captured outputs';
COMMENT ON TABLE sandbox_artifacts IS 'Stores artifacts (stdout, stderr, files) from sandbox runs';



-- ============================================

-- Migration: 046_research_sessions.sql
-- Research Sessions Tables
-- PHASE 19: Web Research Agent (Manus++ with Trust)

-- Research Sessions
CREATE TABLE IF NOT EXISTS research_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  summary TEXT,
  confidence NUMERIC(3, 2), -- 0-1
  claim_graph JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Research Sources
CREATE TABLE IF NOT EXISTS research_sources (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  title TEXT,
  snippet TEXT,
  content TEXT,
  published_date DATE,
  author TEXT,
  domain TEXT,
  recency_score NUMERIC(3, 2), -- 0-1
  source_score NUMERIC(3, 2), -- 0-1
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Research Claims
CREATE TABLE IF NOT EXISTS research_claims (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL REFERENCES research_sources(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  confidence NUMERIC(3, 2) NOT NULL, -- 0-1
  uncertainty TEXT,
  extracted_at TIMESTAMPTZ DEFAULT NOW()
);

-- Research Contradictions
CREATE TABLE IF NOT EXISTS research_contradictions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
  claim1_id TEXT NOT NULL REFERENCES research_claims(id) ON DELETE CASCADE,
  claim2_id TEXT NOT NULL REFERENCES research_claims(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
  explanation TEXT,
  detected_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_research_sessions_user_id ON research_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_research_sessions_created_at ON research_sessions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_research_sources_session_id ON research_sources(session_id);
CREATE INDEX IF NOT EXISTS idx_research_sources_domain ON research_sources(domain);
CREATE INDEX IF NOT EXISTS idx_research_claims_session_id ON research_claims(session_id);
CREATE INDEX IF NOT EXISTS idx_research_claims_source_id ON research_claims(source_id);
CREATE INDEX IF NOT EXISTS idx_research_contradictions_session_id ON research_contradictions(session_id);

-- RLS Policies
ALTER TABLE research_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_contradictions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own research sessions"
  ON research_sessions FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own research sessions"
  ON research_sessions FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own sources"
  ON research_sources FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_sources.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create their own sources"
  ON research_sources FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_sources.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can view their own claims"
  ON research_claims FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_claims.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create their own claims"
  ON research_claims FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_claims.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can view their own contradictions"
  ON research_contradictions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_contradictions.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create their own contradictions"
  ON research_contradictions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM research_sessions
      WHERE research_sessions.id = research_contradictions.session_id
      AND research_sessions.user_id = auth.uid()::text
    )
  );

COMMENT ON TABLE research_sessions IS 'Stores research sessions with claim graphs and summaries';
COMMENT ON TABLE research_sources IS 'Stores research sources with recency and reliability scores';
COMMENT ON TABLE research_claims IS 'Stores extracted claims linked to sources';
COMMENT ON TABLE research_contradictions IS 'Stores detected contradictions between claims';



-- ============================================

-- Migration: 047_execution_queue.sql
-- Execution Queue Tables
-- PHASE 20: Durable Execution Queue + Workers

-- Execution Jobs
CREATE TABLE IF NOT EXISTS execution_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  run_id TEXT NOT NULL,
  step_id TEXT NOT NULL,
  action TEXT NOT NULL,
  payload JSONB NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed', 'failed', 'retrying', 'cancelled')),
  attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 3,
  error TEXT,
  result JSONB,
  retry_after TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_execution_jobs_user_id ON execution_jobs(user_id);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_status ON execution_jobs(status);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_idempotency_key ON execution_jobs(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_run_id ON execution_jobs(run_id);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_step_id ON execution_jobs(step_id);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_priority ON execution_jobs(priority);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_created_at ON execution_jobs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_started_at ON execution_jobs(started_at);
CREATE INDEX IF NOT EXISTS idx_execution_jobs_retry_after ON execution_jobs(retry_after) WHERE retry_after IS NOT NULL;

-- Composite index for efficient job retrieval
CREATE INDEX IF NOT EXISTS idx_execution_jobs_user_status_priority ON execution_jobs(user_id, status, priority DESC, created_at ASC);

-- RLS Policies
ALTER TABLE execution_jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own jobs"
  ON execution_jobs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own jobs"
  ON execution_jobs FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "System can update jobs"
  ON execution_jobs FOR UPDATE
  USING (true); -- System updates (workers)

-- Function to check idempotency
CREATE OR REPLACE FUNCTION check_job_idempotency(
  p_idempotency_key TEXT,
  p_user_id TEXT
)
RETURNS TABLE (
  id TEXT,
  status TEXT,
  result JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    execution_jobs.id,
    execution_jobs.status,
    execution_jobs.result
  FROM execution_jobs
  WHERE execution_jobs.idempotency_key = p_idempotency_key
    AND execution_jobs.user_id = p_user_id
  ORDER BY execution_jobs.created_at DESC
  LIMIT 1;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE execution_jobs IS 'Durable execution queue with idempotency and retry support';
COMMENT ON FUNCTION check_job_idempotency IS 'Check if job with idempotency key already exists';



-- ============================================

-- Migration: 048_secrets_vault_policies.sql
-- Secrets Vault + Permission Policies Tables
-- PHASE 21: Secrets Vault + Permission Policy Engine

-- Secrets Vault
CREATE TABLE IF NOT EXISTS secrets_vault (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  value TEXT NOT NULL, -- Encrypted
  type TEXT NOT NULL CHECK (type IN ('api_key', 'password', 'token', 'credential', 'other')),
  description TEXT,
  tags JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  last_accessed_at TIMESTAMPTZ,
  UNIQUE(user_id, name)
);

-- Audit Logs (with tamper-evident hashes)
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  metadata JSONB,
  hash TEXT NOT NULL, -- SHA256 hash of event
  previous_hash TEXT, -- Hash of previous event (for chaining)
  chain_hash TEXT NOT NULL, -- Hash of entire chain
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Permissions
CREATE TABLE IF NOT EXISTS user_permissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  conditions JSONB,
  granted BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- User Roles
CREATE TABLE IF NOT EXISTS user_roles (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  assigned_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, role)
);

-- Role Policies
CREATE TABLE IF NOT EXISTS role_policies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  role TEXT NOT NULL,
  rules JSONB NOT NULL, -- Array of PolicyRule
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Policies
CREATE TABLE IF NOT EXISTS policies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  rules JSONB NOT NULL, -- Array of PolicyRule
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_secrets_vault_user_id ON secrets_vault(user_id);
CREATE INDEX IF NOT EXISTS idx_secrets_vault_name ON secrets_vault(name);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_hash ON audit_logs(hash);
CREATE INDEX IF NOT EXISTS idx_audit_logs_chain_hash ON audit_logs(chain_hash);
CREATE INDEX IF NOT EXISTS idx_user_permissions_user_id ON user_permissions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_permissions_action_resource ON user_permissions(action, resource);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role);
CREATE INDEX IF NOT EXISTS idx_role_policies_role ON role_policies(role);

-- RLS Policies
ALTER TABLE secrets_vault ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE role_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own secrets"
  ON secrets_vault FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own secrets"
  ON secrets_vault FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own secrets"
  ON secrets_vault FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can delete their own secrets"
  ON secrets_vault FOR DELETE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own audit logs"
  ON audit_logs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "System can create audit logs"
  ON audit_logs FOR INSERT
  WITH CHECK (true); -- System inserts

CREATE POLICY "Users can view their own permissions"
  ON user_permissions FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Admins can manage permissions"
  ON user_permissions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()::text
      AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Users can view their own roles"
  ON user_roles FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Admins can manage roles"
  ON user_roles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()::text
      AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Users can view role policies"
  ON role_policies FOR SELECT
  USING (true); -- Public read

CREATE POLICY "Admins can manage role policies"
  ON role_policies FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()::text
      AND user_roles.role = 'admin'
    )
  );

CREATE POLICY "Users can view policies"
  ON policies FOR SELECT
  USING (true); -- Public read

CREATE POLICY "Admins can manage policies"
  ON policies FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM user_roles
      WHERE user_roles.user_id = auth.uid()::text
      AND user_roles.role = 'admin'
    )
  );

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_secrets_vault_updated_at ON secrets_vault;
CREATE TRIGGER update_secrets_vault_updated_at
  BEFORE UPDATE ON secrets_vault
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_role_policies_updated_at ON role_policies;
CREATE TRIGGER update_role_policies_updated_at
  BEFORE UPDATE ON role_policies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_policies_updated_at ON policies;
CREATE TRIGGER update_policies_updated_at
  BEFORE UPDATE ON policies
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

COMMENT ON TABLE secrets_vault IS 'Encrypted secrets vault per user';
COMMENT ON TABLE audit_logs IS 'Tamper-evident audit logs with hash chains';
COMMENT ON TABLE user_permissions IS 'User-level permissions';
COMMENT ON TABLE user_roles IS 'User role assignments';
COMMENT ON TABLE role_policies IS 'Role-based permission policies';
COMMENT ON TABLE policies IS 'Named permission policies';



-- ============================================

-- Migration: 049_personal_os_unification.sql
-- Personal OS Unification Tables
-- PHASE 22: Personal OS Unification

-- Calendar Events
CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  location TEXT,
  attendees JSONB, -- Array of email addresses
  description TEXT,
  meeting_prep_id TEXT,
  follow_up_draft_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Tasks
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')),
  source TEXT, -- Where task came from (commitment, email, meeting, etc.)
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Follow Throughs
CREATE TABLE IF NOT EXISTS follow_throughs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
  related_to TEXT, -- Related commitment, task, or event ID
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Meeting Preps
CREATE TABLE IF NOT EXISTS meeting_preps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  agenda TEXT,
  talking_points JSONB, -- Array of talking points
  questions JSONB, -- Array of questions
  context TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Follow Up Drafts
CREATE TABLE IF NOT EXISTS follow_up_drafts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL REFERENCES calendar_events(id) ON DELETE CASCADE,
  draft TEXT NOT NULL,
  recipients JSONB, -- Array of email addresses
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Emails (for triage)
CREATE TABLE IF NOT EXISTS emails (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  from_email TEXT NOT NULL,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT,
  received_at TIMESTAMPTZ NOT NULL,
  read BOOLEAN DEFAULT false,
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  category TEXT,
  action_required BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_calendar_events_user_id ON calendar_events(user_id);
CREATE INDEX IF NOT EXISTS idx_calendar_events_start_time ON calendar_events(start_time);
CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON tasks(user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_follow_throughs_user_id ON follow_throughs(user_id);
CREATE INDEX IF NOT EXISTS idx_follow_throughs_due_date ON follow_throughs(due_date);
CREATE INDEX IF NOT EXISTS idx_meeting_preps_user_id ON meeting_preps(user_id);
CREATE INDEX IF NOT EXISTS idx_meeting_preps_event_id ON meeting_preps(event_id);
CREATE INDEX IF NOT EXISTS idx_follow_up_drafts_user_id ON follow_up_drafts(user_id);
CREATE INDEX IF NOT EXISTS idx_follow_up_drafts_event_id ON follow_up_drafts(event_id);
CREATE INDEX IF NOT EXISTS idx_emails_user_id ON emails(user_id);
CREATE INDEX IF NOT EXISTS idx_emails_received_at ON emails(received_at DESC);
CREATE INDEX IF NOT EXISTS idx_emails_read ON emails(read);
CREATE INDEX IF NOT EXISTS idx_emails_priority ON emails(priority);

-- RLS Policies
ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_throughs ENABLE ROW LEVEL SECURITY;
ALTER TABLE meeting_preps ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_up_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own calendar events"
  ON calendar_events FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own calendar events"
  ON calendar_events FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own calendar events"
  ON calendar_events FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own tasks"
  ON tasks FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own tasks"
  ON tasks FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own tasks"
  ON tasks FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own follow-throughs"
  ON follow_throughs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own follow-throughs"
  ON follow_throughs FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own follow-throughs"
  ON follow_throughs FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own meeting preps"
  ON meeting_preps FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own meeting preps"
  ON meeting_preps FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own follow-up drafts"
  ON follow_up_drafts FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own follow-up drafts"
  ON follow_up_drafts FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own emails"
  ON emails FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can create their own emails"
  ON emails FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own emails"
  ON emails FOR UPDATE
  USING (auth.uid()::text = user_id);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS update_calendar_events_updated_at ON calendar_events;
CREATE TRIGGER update_calendar_events_updated_at
  BEFORE UPDATE ON calendar_events
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_tasks_updated_at ON tasks;
CREATE TRIGGER update_tasks_updated_at
  BEFORE UPDATE ON tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_follow_throughs_updated_at ON follow_throughs;
CREATE TRIGGER update_follow_throughs_updated_at
  BEFORE UPDATE ON follow_throughs
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

COMMENT ON TABLE calendar_events IS 'Calendar events with meeting prep and follow-up links';
COMMENT ON TABLE tasks IS 'Tasks from various sources (commitments, emails, meetings)';
COMMENT ON TABLE follow_throughs IS 'Follow-through items from commitments, tasks, or events';
COMMENT ON TABLE meeting_preps IS 'Meeting preparation packets';
COMMENT ON TABLE follow_up_drafts IS 'Follow-up email drafts for meetings';
COMMENT ON TABLE emails IS 'Email triage data';



-- ============================================

-- Migration: 050_team_workspaces_handoffs.sql
-- Team Workspaces + Handoffs Tables
-- PHASE 23: Team Workspaces + Handoffs

-- Workspaces
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  owner_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Workspace Members
CREATE TABLE IF NOT EXISTS workspace_members (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  permissions JSONB,
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(workspace_id, user_id)
);

-- Shared Responsibilities
CREATE TABLE IF NOT EXISTS shared_responsibilities (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  assigned_to JSONB NOT NULL, -- Array of user IDs
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Handoffs
CREATE TABLE IF NOT EXISTS handoffs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  from_user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  to_user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task_id TEXT NOT NULL,
  task_title TEXT NOT NULL,
  task_description TEXT,
  context TEXT,
  priority TEXT CHECK (priority IN ('low', 'medium', 'high')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'completed')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  rejection_reason TEXT
);

-- Handoff Events
CREATE TABLE IF NOT EXISTS handoff_events (
  id TEXT PRIMARY KEY,
  handoff_id TEXT NOT NULL REFERENCES handoffs(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('created', 'accepted', 'rejected', 'completed', 'updated')),
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Approval Chains
CREATE TABLE IF NOT EXISTS approval_chains (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  levels JSONB NOT NULL, -- Array of ApprovalLevel
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Approval Requests
CREATE TABLE IF NOT EXISTS approval_requests (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  chain_id TEXT NOT NULL REFERENCES approval_chains(id) ON DELETE CASCADE,
  requestor_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('task', 'execution', 'expense', 'document', 'other')),
  item_id TEXT NOT NULL,
  item_title TEXT NOT NULL,
  item_description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  current_level INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Approvals
CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES approval_requests(id) ON DELETE CASCADE,
  level INTEGER NOT NULL,
  approver_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  decided_at TIMESTAMPTZ
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_workspaces_owner_id ON workspaces(owner_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_workspace_id ON workspace_members(workspace_id);
CREATE INDEX IF NOT EXISTS idx_workspace_members_user_id ON workspace_members(user_id);
CREATE INDEX IF NOT EXISTS idx_shared_responsibilities_workspace_id ON shared_responsibilities(workspace_id);
CREATE INDEX IF NOT EXISTS idx_handoffs_workspace_id ON handoffs(workspace_id);
CREATE INDEX IF NOT EXISTS idx_handoffs_from_user_id ON handoffs(from_user_id);
CREATE INDEX IF NOT EXISTS idx_handoffs_to_user_id ON handoffs(to_user_id);
CREATE INDEX IF NOT EXISTS idx_handoffs_status ON handoffs(status);
CREATE INDEX IF NOT EXISTS idx_handoff_events_handoff_id ON handoff_events(handoff_id);
CREATE INDEX IF NOT EXISTS idx_approval_chains_workspace_id ON approval_chains(workspace_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_workspace_id ON approval_requests(workspace_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_chain_id ON approval_requests(chain_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_requestor_id ON approval_requests(requestor_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_status ON approval_requests(status);
CREATE INDEX IF NOT EXISTS idx_approvals_request_id ON approvals(request_id);
CREATE INDEX IF NOT EXISTS idx_approvals_approver_id ON approvals(approver_id);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status);

-- RLS Policies
ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_responsibilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE handoffs ENABLE ROW LEVEL SECURITY;
ALTER TABLE handoff_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_chains ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view workspaces they're members of"
  ON workspaces FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = workspaces.id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create workspaces"
  ON workspaces FOR INSERT
  WITH CHECK (auth.uid()::text = owner_id);

CREATE POLICY "Owners and admins can update workspaces"
  ON workspaces FOR UPDATE
  USING (
    auth.uid()::text = owner_id OR
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = workspaces.id
      AND workspace_members.user_id = auth.uid()::text
      AND workspace_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Users can view workspace members"
  ON workspace_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members wm
      WHERE wm.workspace_id = workspace_members.workspace_id
      AND wm.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Owners and admins can add members"
  ON workspace_members FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = workspace_members.workspace_id
      AND workspace_members.user_id = auth.uid()::text
      AND workspace_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Users can view shared responsibilities in their workspaces"
  ON shared_responsibilities FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = shared_responsibilities.workspace_id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Workspace members can create shared responsibilities"
  ON shared_responsibilities FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = shared_responsibilities.workspace_id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can view handoffs they're involved in"
  ON handoffs FOR SELECT
  USING (
    auth.uid()::text = from_user_id OR
    auth.uid()::text = to_user_id
  );

CREATE POLICY "Users can create handoffs"
  ON handoffs FOR INSERT
  WITH CHECK (auth.uid()::text = from_user_id);

CREATE POLICY "Users can update their own handoffs"
  ON handoffs FOR UPDATE
  USING (
    auth.uid()::text = from_user_id OR
    auth.uid()::text = to_user_id
  );

CREATE POLICY "Users can view handoff events for their handoffs"
  ON handoff_events FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM handoffs
      WHERE handoffs.id = handoff_events.handoff_id
      AND (handoffs.from_user_id = auth.uid()::text OR handoffs.to_user_id = auth.uid()::text)
    )
  );

CREATE POLICY "System can create handoff events"
  ON handoff_events FOR INSERT
  WITH CHECK (true); -- System inserts

CREATE POLICY "Users can view approval chains in their workspaces"
  ON approval_chains FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = approval_chains.workspace_id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "Admins can manage approval chains"
  ON approval_chains FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = approval_chains.workspace_id
      AND workspace_members.user_id = auth.uid()::text
      AND workspace_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "Users can view approval requests they're involved in"
  ON approval_requests FOR SELECT
  USING (
    auth.uid()::text = requestor_id OR
    EXISTS (
      SELECT 1 FROM approvals
      WHERE approvals.request_id = approval_requests.id
      AND approvals.approver_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create approval requests"
  ON approval_requests FOR INSERT
  WITH CHECK (auth.uid()::text = requestor_id);

CREATE POLICY "Users can view approvals for their requests"
  ON approvals FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM approval_requests
      WHERE approval_requests.id = approvals.request_id
      AND (approval_requests.requestor_id = auth.uid()::text OR approvals.approver_id = auth.uid()::text)
    )
  );

CREATE POLICY "Approvers can update their approvals"
  ON approvals FOR UPDATE
  USING (auth.uid()::text = approver_id);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS update_workspaces_updated_at ON workspaces;
CREATE TRIGGER update_workspaces_updated_at
  BEFORE UPDATE ON workspaces
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_shared_responsibilities_updated_at ON shared_responsibilities;
CREATE TRIGGER update_shared_responsibilities_updated_at
  BEFORE UPDATE ON shared_responsibilities
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_approval_chains_updated_at ON approval_chains;
CREATE TRIGGER update_approval_chains_updated_at
  BEFORE UPDATE ON approval_chains
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

COMMENT ON TABLE workspaces IS 'Team workspaces';
COMMENT ON TABLE workspace_members IS 'Workspace members with roles';
COMMENT ON TABLE shared_responsibilities IS 'Shared responsibilities across team';
COMMENT ON TABLE handoffs IS 'Task handoffs between team members';
COMMENT ON TABLE handoff_events IS 'Events tracking handoff lifecycle';
COMMENT ON TABLE approval_chains IS 'Multi-level approval chains';
COMMENT ON TABLE approval_requests IS 'Approval requests flowing through chains';
COMMENT ON TABLE approvals IS 'Individual approvals within requests';



-- ============================================

-- Migration: 051_marketplace_sdk.sql
-- Marketplace SDK Enhancements
-- PHASE 24: Marketplace SDK + Verified Packs

-- Add signature and verification fields to marketplace_packs
ALTER TABLE marketplace_packs
ADD COLUMN IF NOT EXISTS signature JSONB,
ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS verification_status TEXT DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected', 'flagged')),
ADD COLUMN IF NOT EXISTS risk_score INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS validation_errors JSONB,
ADD COLUMN IF NOT EXISTS validation_warnings JSONB;

-- Pack Versions Table
CREATE TABLE IF NOT EXISTS pack_versions (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  manifest JSONB NOT NULL,
  signature JSONB,
  verified BOOLEAN DEFAULT false,
  published_at TIMESTAMPTZ,
  deprecated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pack_id, version)
);

-- Pack Ratings
CREATE TABLE IF NOT EXISTS pack_ratings (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  review TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(pack_id, user_id)
);

-- Abuse Reports
CREATE TABLE IF NOT EXISTS abuse_reports (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  reported_by TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by TEXT REFERENCES auth.users(id),
  reviewed_at TIMESTAMPTZ,
  resolution TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Pack Installations (tracking)
CREATE TABLE IF NOT EXISTS pack_installations (
  id TEXT PRIMARY KEY,
  pack_id TEXT NOT NULL REFERENCES marketplace_packs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  version TEXT NOT NULL,
  installed_at TIMESTAMPTZ DEFAULT NOW(),
  uninstalled_at TIMESTAMPTZ,
  active BOOLEAN DEFAULT true
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_pack_versions_pack_id ON pack_versions(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_versions_version ON pack_versions(version);
CREATE INDEX IF NOT EXISTS idx_pack_ratings_pack_id ON pack_ratings(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_ratings_user_id ON pack_ratings(user_id);
CREATE INDEX IF NOT EXISTS idx_abuse_reports_pack_id ON abuse_reports(pack_id);
CREATE INDEX IF NOT EXISTS idx_abuse_reports_status ON abuse_reports(status);
CREATE INDEX IF NOT EXISTS idx_pack_installations_pack_id ON pack_installations(pack_id);
CREATE INDEX IF NOT EXISTS idx_pack_installations_user_id ON pack_installations(user_id);
CREATE INDEX IF NOT EXISTS idx_pack_installations_active ON pack_installations(active);

-- RLS Policies
ALTER TABLE pack_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE pack_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE abuse_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE pack_installations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view pack versions"
  ON pack_versions FOR SELECT
  USING (true);

CREATE POLICY "Pack authors can create versions"
  ON pack_versions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM marketplace_packs
      WHERE marketplace_packs.id = pack_versions.pack_id
      AND marketplace_packs.author_id = auth.uid()::text
    )
  );

CREATE POLICY "Anyone can view pack ratings"
  ON pack_ratings FOR SELECT
  USING (true);

CREATE POLICY "Users can create their own ratings"
  ON pack_ratings FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own ratings"
  ON pack_ratings FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Anyone can view abuse reports (limited)"
  ON abuse_reports FOR SELECT
  USING (
    auth.uid()::text = reported_by OR
    EXISTS (
      SELECT 1 FROM marketplace_packs
      WHERE marketplace_packs.id = abuse_reports.pack_id
      AND marketplace_packs.author_id = auth.uid()::text
    )
  );

CREATE POLICY "Users can create abuse reports"
  ON abuse_reports FOR INSERT
  WITH CHECK (auth.uid()::text = reported_by);

CREATE POLICY "Users can view their own installations"
  ON pack_installations FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can install packs"
  ON pack_installations FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own installations"
  ON pack_installations FOR UPDATE
  USING (auth.uid()::text = user_id);

-- Triggers for updated_at
DROP TRIGGER IF EXISTS update_pack_ratings_updated_at ON pack_ratings;
CREATE TRIGGER update_pack_ratings_updated_at
  BEFORE UPDATE ON pack_ratings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS update_abuse_reports_updated_at ON abuse_reports;
CREATE TRIGGER update_abuse_reports_updated_at
  BEFORE UPDATE ON abuse_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- Functions for pack statistics
CREATE OR REPLACE FUNCTION get_pack_rating_stats(pack_id_param TEXT)
RETURNS TABLE (
  average_rating NUMERIC,
  total_ratings INTEGER,
  rating_distribution JSONB
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COALESCE(AVG(rating), 0)::NUMERIC(3, 2) as average_rating,
    COUNT(*)::INTEGER as total_ratings,
    jsonb_build_object(
      '1', COUNT(*) FILTER (WHERE rating = 1),
      '2', COUNT(*) FILTER (WHERE rating = 2),
      '3', COUNT(*) FILTER (WHERE rating = 3),
      '4', COUNT(*) FILTER (WHERE rating = 4),
      '5', COUNT(*) FILTER (WHERE rating = 5)
    ) as rating_distribution
  FROM pack_ratings
  WHERE pack_id = pack_id_param;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE pack_versions IS 'Version history for marketplace packs';
COMMENT ON TABLE pack_ratings IS 'User ratings and reviews for packs';
COMMENT ON TABLE abuse_reports IS 'Abuse reports for packs';
COMMENT ON TABLE pack_installations IS 'Pack installation tracking';



-- ============================================

-- Migration: 052_user_model_preferences.sql
-- User Model Preferences
-- PHASE A1 — MULTI-MODEL ORCHESTRATION

-- Add model preference to user_preferences (if table exists)
DO $$
BEGIN
  -- Check if user_preferences table exists
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_preferences') THEN
    -- Add model_preference column if it doesn't exist
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'user_preferences' 
      AND column_name = 'model_preference'
    ) THEN
      ALTER TABLE user_preferences
      ADD COLUMN model_preference TEXT DEFAULT 'balanced' CHECK (model_preference IN ('fast', 'balanced', 'max_quality'));
    END IF;

    -- Add vendor_preference column if it doesn't exist
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns 
      WHERE table_name = 'user_preferences' 
      AND column_name = 'vendor_preference'
    ) THEN
      ALTER TABLE user_preferences
      ADD COLUMN vendor_preference TEXT CHECK (vendor_preference IN ('openai', 'anthropic', 'google', 'local'));
    END IF;
  ELSE
    -- Create user_preferences table if it doesn't exist
    CREATE TABLE IF NOT EXISTS user_preferences (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      model_preference TEXT DEFAULT 'balanced' CHECK (model_preference IN ('fast', 'balanced', 'max_quality')),
      vendor_preference TEXT CHECK (vendor_preference IN ('openai', 'anthropic', 'google', 'local')),
      budget_policy TEXT DEFAULT 'moderate' CHECK (budget_policy IN ('strict', 'moderate', 'unlimited')),
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_user_preferences_user_id ON user_preferences(user_id);
    
    ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;

    CREATE POLICY "Users can view their own preferences"
      ON user_preferences FOR SELECT
      USING (auth.uid()::text = user_id);

    CREATE POLICY "Users can update their own preferences"
      ON user_preferences FOR UPDATE
      USING (auth.uid()::text = user_id);

    CREATE POLICY "Users can insert their own preferences"
      ON user_preferences FOR INSERT
      WITH CHECK (auth.uid()::text = user_id);
  END IF;
END $$;

COMMENT ON COLUMN user_preferences.model_preference IS 'User preference: fast, balanced, or max_quality';
COMMENT ON COLUMN user_preferences.vendor_preference IS 'Preferred vendor: openai, anthropic, google, or local';



-- ============================================

-- Migration: 053_world_model.sql
-- World Model Engine
-- PHASE A — WORLD MODEL ENGINE

-- World Beliefs Table
CREATE TABLE IF NOT EXISTS world_beliefs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('user', 'business', 'person', 'project', 'risk', 'constraint', 'preference', 'fact')),
  entity_id TEXT NOT NULL,
  attribute TEXT NOT NULL,
  value JSONB NOT NULL,
  confidence NUMERIC(3, 2) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  source TEXT NOT NULL CHECK (source IN ('user_explicit', 'user_implicit', 'inference', 'external', 'system')),
  source_details TEXT,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decay_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.01 CHECK (decay_rate >= 0 AND decay_rate <= 1),
  last_verified TIMESTAMPTZ,
  contradictions TEXT[] DEFAULT '{}',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- World Contradictions Table
CREATE TABLE IF NOT EXISTS world_contradictions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  belief_ids TEXT[] NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('direct', 'temporal', 'logical')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'minor')),
  description TEXT NOT NULL,
  resolution TEXT CHECK (resolution IN ('resolved', 'pending', 'ignored')),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_world_beliefs_user_id ON world_beliefs(user_id);
CREATE INDEX IF NOT EXISTS idx_world_beliefs_entity ON world_beliefs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_world_beliefs_attribute ON world_beliefs(entity_type, entity_id, attribute);
CREATE INDEX IF NOT EXISTS idx_world_beliefs_timestamp ON world_beliefs(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_world_beliefs_confidence ON world_beliefs(confidence DESC);
CREATE INDEX IF NOT EXISTS idx_world_contradictions_user_id ON world_contradictions(user_id);
CREATE INDEX IF NOT EXISTS idx_world_contradictions_resolution ON world_contradictions(resolution) WHERE resolution = 'pending';

-- RLS Policies
ALTER TABLE world_beliefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE world_contradictions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own beliefs"
  ON world_beliefs FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own beliefs"
  ON world_beliefs FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own beliefs"
  ON world_beliefs FOR UPDATE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can delete their own beliefs"
  ON world_beliefs FOR DELETE
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can view their own contradictions"
  ON world_contradictions FOR SELECT
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert their own contradictions"
  ON world_contradictions FOR INSERT
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update their own contradictions"
  ON world_contradictions FOR UPDATE
  USING (auth.uid()::text = user_id);

-- Triggers
CREATE OR REPLACE FUNCTION update_world_beliefs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_world_beliefs_updated_at
  BEFORE UPDATE ON world_beliefs
  FOR EACH ROW
  EXECUTE FUNCTION update_world_beliefs_updated_at();

CREATE OR REPLACE FUNCTION update_world_contradictions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_world_contradictions_updated_at
  BEFORE UPDATE ON world_contradictions
  FOR EACH ROW
  EXECUTE FUNCTION update_world_contradictions_updated_at();

-- Comments
COMMENT ON TABLE world_beliefs IS 'Persistent world model beliefs with confidence, source, and decay';
COMMENT ON TABLE world_contradictions IS 'Detected contradictions in world model beliefs';
COMMENT ON COLUMN world_beliefs.decay_rate IS 'Exponential decay rate per day (0-1, higher = faster decay)';
COMMENT ON COLUMN world_beliefs.confidence IS 'Confidence score 0-1, decays over time based on decay_rate';



-- ============================================

-- Migration: 054_user_constitution.sql
-- PHASE D: User Constitution Engine
-- Allows users to define absolute rules that override system behavior

CREATE TABLE IF NOT EXISTS user_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rule_text TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('execution', 'content', 'tone', 'safety', 'other')),
  priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium', 'low')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  version INTEGER NOT NULL DEFAULT 1,
  trigger_count INTEGER NOT NULL DEFAULT 0,
  last_triggered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Partial unique: one active rule per (user_id, rule_text)
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_rules_user_rule_text_enabled
  ON user_rules (user_id, rule_text) WHERE enabled = true;

CREATE INDEX IF NOT EXISTS idx_user_rules_user_id ON user_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_user_rules_enabled ON user_rules(enabled) WHERE enabled = true;
CREATE INDEX IF NOT EXISTS idx_user_rules_priority ON user_rules(priority);

-- RLS Policies
ALTER TABLE user_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own rules"
  ON user_rules FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own rules"
  ON user_rules FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own rules"
  ON user_rules FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own rules"
  ON user_rules FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_user_rules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_user_rules_updated_at
  BEFORE UPDATE ON user_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_user_rules_updated_at();



-- ============================================

-- Migration: 055_competence_awareness.sql
-- PHASE E: Competence Awareness Layer
-- Tracks system competence per domain with confidence and success rates

CREATE TABLE IF NOT EXISTS competence_tracking (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  success_rate DECIMAL(5, 4) NOT NULL DEFAULT 0.0 CHECK (success_rate >= 0 AND success_rate <= 1),
  average_confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.0 CHECK (average_confidence >= 0 AND average_confidence <= 1),
  competence_level TEXT NOT NULL DEFAULT 'learning' CHECK (competence_level IN ('expert', 'proficient', 'capable', 'learning', 'novice')),
  last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_success_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_competence_tracking_user_id ON competence_tracking(user_id);
CREATE INDEX IF NOT EXISTS idx_competence_tracking_domain ON competence_tracking(domain);
CREATE INDEX IF NOT EXISTS idx_competence_tracking_competence_level ON competence_tracking(competence_level);

-- RLS Policies
ALTER TABLE competence_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own competence tracking"
  ON competence_tracking FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own competence tracking"
  ON competence_tracking FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own competence tracking"
  ON competence_tracking FOR UPDATE
  USING (auth.uid() = user_id);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_competence_tracking_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_competence_tracking_updated_at
  BEFORE UPDATE ON competence_tracking
  FOR EACH ROW
  EXECUTE FUNCTION update_competence_tracking_updated_at();



-- ============================================

-- Migration: 056_taste_originality.sql
-- PHASE F: Taste & Originality Engine
-- Tracks user style preferences and taste configuration

CREATE TABLE IF NOT EXISTS style_priors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  preference TEXT NOT NULL,
  examples TEXT[] NOT NULL DEFAULT '{}',
  strength DECIMAL(3, 2) NOT NULL DEFAULT 0.7 CHECK (strength >= 0 AND strength <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain, preference)
);

CREATE TABLE IF NOT EXISTS user_taste_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  use_contrastive_ideation BOOLEAN NOT NULL DEFAULT false,
  require_opinionated BOOLEAN NOT NULL DEFAULT false,
  apply_style_priors BOOLEAN NOT NULL DEFAULT true,
  creative_risk_mode BOOLEAN NOT NULL DEFAULT false,
  originality_weight DECIMAL(3, 2) NOT NULL DEFAULT 0.3 CHECK (originality_weight >= 0 AND originality_weight <= 1),
  quality_weight DECIMAL(3, 2) NOT NULL DEFAULT 0.4 CHECK (quality_weight >= 0 AND quality_weight <= 1),
  opinionated_weight DECIMAL(3, 2) NOT NULL DEFAULT 0.2 CHECK (opinionated_weight >= 0 AND opinionated_weight <= 1),
  style_weight DECIMAL(3, 2) NOT NULL DEFAULT 0.1 CHECK (style_weight >= 0 AND style_weight <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_style_priors_user_id ON style_priors(user_id);
CREATE INDEX IF NOT EXISTS idx_style_priors_domain ON style_priors(domain);
CREATE INDEX IF NOT EXISTS idx_user_taste_config_user_id ON user_taste_config(user_id);

-- RLS Policies
ALTER TABLE style_priors ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_taste_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own style priors"
  ON style_priors FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own style priors"
  ON style_priors FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own style priors"
  ON style_priors FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own style priors"
  ON style_priors FOR DELETE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own taste config"
  ON user_taste_config FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own taste config"
  ON user_taste_config FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own taste config"
  ON user_taste_config FOR UPDATE
  USING (auth.uid() = user_id);

-- Triggers to update updated_at
CREATE OR REPLACE FUNCTION update_style_priors_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_style_priors_updated_at
  BEFORE UPDATE ON style_priors
  FOR EACH ROW
  EXECUTE FUNCTION update_style_priors_updated_at();

CREATE OR REPLACE FUNCTION update_user_taste_config_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_user_taste_config_updated_at
  BEFORE UPDATE ON user_taste_config
  FOR EACH ROW
  EXECUTE FUNCTION update_user_taste_config_updated_at();



-- ============================================

-- Migration: 057_local_operator_extension.sql
-- PHASE 1: Local Operator Extension Support
-- Chrome extension integration for trusted browser automation

-- Extension sessions table
CREATE TABLE IF NOT EXISTS extension_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  session_id TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, device_id)
);

-- Extension action queue (for polling/SSE)
CREATE TABLE IF NOT EXISTS extension_action_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL REFERENCES extension_sessions(session_id) ON DELETE CASCADE,
  step_id UUID NOT NULL REFERENCES plan_steps(id) ON DELETE CASCADE,
  action_data JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending, executing, completed, failed
  result_data JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  INDEX idx_extension_action_queue_user_session (user_id, session_id),
  INDEX idx_extension_action_queue_status (status),
  INDEX idx_extension_action_queue_step (step_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_extension_sessions_user ON extension_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_extension_sessions_expires ON extension_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_extension_sessions_session ON extension_sessions(session_id);

-- RLS policies
ALTER TABLE extension_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE extension_action_queue ENABLE ROW LEVEL SECURITY;

-- Users can only see their own sessions
CREATE POLICY "Users can view their own extension sessions"
  ON extension_sessions
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can only see their own action queue items
CREATE POLICY "Users can view their own action queue"
  ON extension_action_queue
  FOR SELECT
  USING (auth.uid() = user_id);

-- Service role can manage all sessions (for server-side operations)
CREATE POLICY "Service role can manage extension sessions"
  ON extension_sessions
  FOR ALL
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role can manage action queue"
  ON extension_action_queue
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- Function to clean up expired sessions
CREATE OR REPLACE FUNCTION cleanup_expired_extension_sessions()
RETURNS void AS $$
BEGIN
  DELETE FROM extension_sessions
  WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_extension_sessions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
CREATE TRIGGER extension_sessions_updated_at
  BEFORE UPDATE ON extension_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_extension_sessions_updated_at();

-- Comments
COMMENT ON TABLE extension_sessions IS 'Chrome extension sessions for local operator';
COMMENT ON TABLE extension_action_queue IS 'Action queue for local operator extension';
COMMENT ON COLUMN extension_sessions.device_id IS 'Unique device identifier (e.g., Chrome extension ID)';
COMMENT ON COLUMN extension_sessions.session_id IS 'Session token for WebSocket/SSE connection';
COMMENT ON COLUMN extension_action_queue.action_data IS 'LocalOperatorAction JSON';



-- ============================================

-- Migration: 058_multimodal_execution.sql
-- PHASE 3: Multimodal Execution Support
-- Tables for storing multimodal processing results and meeting packs

-- Meeting packs table
CREATE TABLE IF NOT EXISTS meeting_packs (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transcription TEXT NOT NULL,
  summary TEXT,
  tasks JSONB NOT NULL DEFAULT '[]',
  follow_ups JSONB NOT NULL DEFAULT '[]',
  calendar_events JSONB NOT NULL DEFAULT '[]',
  meeting_notes TEXT,
  notes_format TEXT DEFAULT 'markdown',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meeting_packs_user ON meeting_packs(user_id);
CREATE INDEX IF NOT EXISTS idx_meeting_packs_created ON meeting_packs(created_at);

-- Multimodal processing results
CREATE TABLE IF NOT EXISTS multimodal_processing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  processing_type TEXT NOT NULL, -- 'screenshot', 'pdf', 'doc', 'video', 'audio'
  source_url TEXT,
  source_hash TEXT, -- Hash of source content for deduplication
  analysis_result JSONB NOT NULL,
  extracted_tasks JSONB NOT NULL DEFAULT '[]',
  outcome_contract JSONB,
  execution_plan JSONB,
  proof_bundle JSONB,
  status TEXT NOT NULL DEFAULT 'completed', -- 'processing', 'completed', 'failed'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_multimodal_user ON multimodal_processing(user_id);
CREATE INDEX IF NOT EXISTS idx_multimodal_type ON multimodal_processing(processing_type);
CREATE INDEX IF NOT EXISTS idx_multimodal_hash ON multimodal_processing(source_hash);

-- RLS policies
ALTER TABLE meeting_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE multimodal_processing ENABLE ROW LEVEL SECURITY;

-- Users can only see their own meeting packs
CREATE POLICY "Users can view their own meeting packs"
  ON meeting_packs
  FOR SELECT
  USING (auth.uid() = user_id);

-- Users can only see their own multimodal processing
CREATE POLICY "Users can view their own multimodal processing"
  ON multimodal_processing
  FOR SELECT
  USING (auth.uid() = user_id);

-- Service role can manage all records
CREATE POLICY "Service role can manage meeting packs"
  ON meeting_packs
  FOR ALL
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Service role can manage multimodal processing"
  ON multimodal_processing
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- Comments
COMMENT ON TABLE meeting_packs IS 'Meeting recording packs with tasks, follow-ups, calendar events, and notes';
COMMENT ON TABLE multimodal_processing IS 'Multimodal document processing results (screenshots, PDFs, videos, audio)';
COMMENT ON COLUMN meeting_packs.tasks IS 'Array of extracted action tasks';
COMMENT ON COLUMN meeting_packs.follow_ups IS 'Array of extracted follow-up tasks';
COMMENT ON COLUMN meeting_packs.calendar_events IS 'Array of extracted calendar events';
COMMENT ON COLUMN multimodal_processing.source_hash IS 'Hash of source content for deduplication';



-- ============================================

-- Migration: 059_swarm_orchestration.sql
-- PHASE 4: True Swarm (Parallel Agents) Support
-- Tables for storing multi-agent swarm orchestrations and results

-- Swarm orchestrations table
CREATE TABLE IF NOT EXISTS swarm_orchestrations (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  run_id UUID, -- Optional: link to an execution run
  task TEXT NOT NULL,
  agents TEXT[] NOT NULL, -- Array of agent types: ['planner', 'researcher', 'skeptic', etc.]
  status TEXT NOT NULL DEFAULT 'running', -- 'running', 'completed', 'failed', 'vetoed'
  final_score NUMERIC, -- Quality score from Quality Judge (0.0 - 1.0)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  metadata JSONB, -- Additional metadata about the orchestration
  CONSTRAINT valid_status CHECK (status IN ('running', 'completed', 'failed', 'vetoed')),
  CONSTRAINT valid_score CHECK (final_score IS NULL OR (final_score >= 0 AND final_score <= 1))
);

CREATE INDEX idx_swarm_orchestrations_user ON swarm_orchestrations(user_id);
CREATE INDEX idx_swarm_orchestrations_run ON swarm_orchestrations(run_id);
CREATE INDEX idx_swarm_orchestrations_status ON swarm_orchestrations(status);
CREATE INDEX idx_swarm_orchestrations_created ON swarm_orchestrations(created_at);

-- Agent results table
CREATE TABLE IF NOT EXISTS swarm_agent_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  orchestration_id TEXT NOT NULL REFERENCES swarm_orchestrations(id) ON DELETE CASCADE,
  agent_type TEXT NOT NULL, -- 'planner', 'researcher', 'executor', 'skeptic', 'quality_judge', 'reputation_guard'
  success BOOLEAN NOT NULL DEFAULT true,
  result JSONB, -- Agent-specific result data
  error TEXT,
  reasoning TEXT,
  position TEXT, -- 'support', 'oppose', 'neutral'
  confidence NUMERIC, -- 0.0 - 1.0
  evidence TEXT[], -- Array of evidence strings
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB,
  CONSTRAINT valid_position CHECK (position IN ('support', 'oppose', 'neutral')),
  CONSTRAINT valid_confidence CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1))
);

CREATE INDEX idx_swarm_agent_results_orchestration ON swarm_agent_results(orchestration_id);
CREATE INDEX idx_swarm_agent_results_type ON swarm_agent_results(agent_type);
CREATE INDEX idx_swarm_agent_results_position ON swarm_agent_results(position);

-- Conflicts table
CREATE TABLE IF NOT EXISTS swarm_conflicts (
  id TEXT PRIMARY KEY,
  orchestration_id TEXT NOT NULL REFERENCES swarm_orchestrations(id) ON DELETE CASCADE,
  agents TEXT[] NOT NULL, -- Array of agent types involved in conflict
  issue TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT false,
  resolution JSONB, -- { winner: agent_type, evidence: string[], reasoning: string }
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_swarm_conflicts_orchestration ON swarm_conflicts(orchestration_id);
CREATE INDEX idx_swarm_conflicts_resolved ON swarm_conflicts(resolved);

-- Conflict positions (detailed positions from each agent)
CREATE TABLE IF NOT EXISTS swarm_conflict_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conflict_id TEXT NOT NULL REFERENCES swarm_conflicts(id) ON DELETE CASCADE,
  agent_type TEXT NOT NULL,
  position TEXT NOT NULL, -- 'support', 'oppose', 'neutral'
  evidence TEXT[] NOT NULL DEFAULT '[]',
  reasoning TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_position CHECK (position IN ('support', 'oppose', 'neutral'))
);

CREATE INDEX idx_swarm_conflict_positions_conflict ON swarm_conflict_positions(conflict_id);
CREATE INDEX idx_swarm_conflict_positions_agent ON swarm_conflict_positions(agent_type);

-- RLS Policies
ALTER TABLE swarm_orchestrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE swarm_agent_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE swarm_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE swarm_conflict_positions ENABLE ROW LEVEL SECURITY;

-- Users can only access their own swarm orchestrations
CREATE POLICY "Users can view their own swarm orchestrations"
  ON swarm_orchestrations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own swarm orchestrations"
  ON swarm_orchestrations FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own swarm orchestrations"
  ON swarm_orchestrations FOR UPDATE
  USING (auth.uid() = user_id);

-- Users can only access agent results for their orchestrations
CREATE POLICY "Users can view agent results for their orchestrations"
  ON swarm_agent_results FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM swarm_orchestrations
      WHERE swarm_orchestrations.id = swarm_agent_results.orchestration_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert agent results for their orchestrations"
  ON swarm_agent_results FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM swarm_orchestrations
      WHERE swarm_orchestrations.id = swarm_agent_results.orchestration_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

-- Users can only access conflicts for their orchestrations
CREATE POLICY "Users can view conflicts for their orchestrations"
  ON swarm_conflicts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM swarm_orchestrations
      WHERE swarm_orchestrations.id = swarm_conflicts.orchestration_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert conflicts for their orchestrations"
  ON swarm_conflicts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM swarm_orchestrations
      WHERE swarm_orchestrations.id = swarm_conflicts.orchestration_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

-- Users can only access conflict positions for their orchestrations
CREATE POLICY "Users can view conflict positions for their orchestrations"
  ON swarm_conflict_positions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM swarm_conflicts
      JOIN swarm_orchestrations ON swarm_orchestrations.id = swarm_conflicts.orchestration_id
      WHERE swarm_conflicts.id = swarm_conflict_positions.conflict_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert conflict positions for their orchestrations"
  ON swarm_conflict_positions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM swarm_conflicts
      JOIN swarm_orchestrations ON swarm_orchestrations.id = swarm_conflicts.orchestration_id
      WHERE swarm_conflicts.id = swarm_conflict_positions.conflict_id
      AND swarm_orchestrations.user_id = auth.uid()
    )
  );



-- ============================================

-- Migration: 060_router_verification.sql
-- PHASE 5: Perfect Router (Never Misroutes)
-- Tables for router verification and misroute tracking

-- Router misroutes table (for learning and analysis)
CREATE TABLE IF NOT EXISTS router_misroutes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  original_mode TEXT NOT NULL, -- 'THINK', 'PREPARE', 'EXECUTE'
  corrected_mode TEXT NOT NULL, -- 'THINK', 'PREPARE', 'EXECUTE'
  original_confidence NUMERIC NOT NULL, -- 0.0 - 1.0
  domain TEXT,
  actionability TEXT,
  reason TEXT, -- Why the misroute was detected
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_original_mode CHECK (original_mode IN ('THINK', 'PREPARE', 'EXECUTE')),
  CONSTRAINT valid_corrected_mode CHECK (corrected_mode IN ('THINK', 'PREPARE', 'EXECUTE')),
  CONSTRAINT valid_confidence CHECK (original_confidence >= 0 AND original_confidence <= 1)
);

CREATE INDEX idx_router_misroutes_user ON router_misroutes(user_id);
CREATE INDEX idx_router_misroutes_original_mode ON router_misroutes(original_mode);
CREATE INDEX idx_router_misroutes_corrected_mode ON router_misroutes(corrected_mode);
CREATE INDEX idx_router_misroutes_created ON router_misroutes(created_at);

-- Router audit log (for all routing decisions)
CREATE TABLE IF NOT EXISTS router_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  routed_mode TEXT NOT NULL, -- 'THINK', 'PREPARE', 'EXECUTE'
  verified_mode TEXT, -- 'THINK', 'PREPARE', 'EXECUTE' (after verification)
  confidence NUMERIC NOT NULL, -- 0.0 - 1.0
  domain TEXT,
  actionability TEXT,
  verified BOOLEAN NOT NULL DEFAULT false,
  misroute_detected BOOLEAN NOT NULL DEFAULT false,
  run_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_routed_mode CHECK (routed_mode IN ('THINK', 'PREPARE', 'EXECUTE')),
  CONSTRAINT valid_verified_mode CHECK (verified_mode IS NULL OR verified_mode IN ('THINK', 'PREPARE', 'EXECUTE')),
  CONSTRAINT valid_confidence CHECK (confidence >= 0 AND confidence <= 1)
);

CREATE INDEX idx_router_audit_user ON router_audit_log(user_id);
CREATE INDEX idx_router_audit_mode ON router_audit_log(routed_mode);
CREATE INDEX idx_router_audit_verified ON router_audit_log(verified);
CREATE INDEX idx_router_audit_misroute ON router_audit_log(misroute_detected);
CREATE INDEX idx_router_audit_created ON router_audit_log(created_at);

-- Router performance metrics (for tracking router accuracy)
CREATE TABLE IF NOT EXISTS router_performance_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  total_routes INTEGER NOT NULL DEFAULT 0,
  think_routes INTEGER NOT NULL DEFAULT 0,
  prepare_routes INTEGER NOT NULL DEFAULT 0,
  execute_routes INTEGER NOT NULL DEFAULT 0,
  misroutes_detected INTEGER NOT NULL DEFAULT 0,
  think_to_execute_misroutes INTEGER NOT NULL DEFAULT 0,
  execute_to_think_misroutes INTEGER NOT NULL DEFAULT 0,
  avg_confidence NUMERIC NOT NULL DEFAULT 0.0,
  verification_rate NUMERIC NOT NULL DEFAULT 0.0, -- Percentage of routes verified
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date),
  CONSTRAINT valid_confidence CHECK (avg_confidence >= 0 AND avg_confidence <= 1),
  CONSTRAINT valid_verification_rate CHECK (verification_rate >= 0 AND verification_rate <= 1)
);

CREATE INDEX idx_router_performance_user ON router_performance_metrics(user_id);
CREATE INDEX idx_router_performance_date ON router_performance_metrics(date);

-- RLS Policies
ALTER TABLE router_misroutes ENABLE ROW LEVEL SECURITY;
ALTER TABLE router_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE router_performance_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE router_feedback ENABLE ROW LEVEL SECURITY;

-- Users can only access their own misroutes
CREATE POLICY "Users can view their own misroutes"
  ON router_misroutes FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert misroutes"
  ON router_misroutes FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own audit logs
CREATE POLICY "Users can view their own audit logs"
  ON router_audit_log FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert audit logs"
  ON router_audit_log FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own performance metrics
CREATE POLICY "Users can view their own performance metrics"
  ON router_performance_metrics FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can upsert performance metrics"
  ON router_performance_metrics FOR ALL
  USING (true); -- System can manage metrics for any user

-- Users can only access their own feedback
CREATE POLICY "Users can view their own feedback"
  ON router_feedback FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own feedback"
  ON router_feedback FOR INSERT
  WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 061_connector_framework.sql
-- PHASE 6: Connector Framework & Reliability
-- Tables for connector health monitoring, token management, multi-account support, and capability contracts

-- Connector health checks
CREATE TABLE IF NOT EXISTS connector_health_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connector_id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  healthy BOOLEAN NOT NULL,
  status TEXT NOT NULL, -- 'connected', 'disconnected', 'error', 'expired'
  error TEXT,
  error_code TEXT, -- ConnectorErrorCode enum
  auto_repaired BOOLEAN NOT NULL DEFAULT false,
  repair_action TEXT,
  response_time_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_status CHECK (status IN ('connected', 'disconnected', 'error', 'expired'))
);

CREATE INDEX idx_connector_health_connector ON connector_health_checks(connector_id);
CREATE INDEX idx_connector_health_user ON connector_health_checks(user_id);
CREATE INDEX idx_connector_health_healthy ON connector_health_checks(healthy);
CREATE INDEX idx_connector_health_created ON connector_health_checks(created_at);

-- Connector accounts (multi-account support)
CREATE TABLE IF NOT EXISTS connector_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connector_id TEXT NOT NULL,
  account_name TEXT NOT NULL,
  account_email TEXT,
  account_id TEXT, -- External account ID
  is_default BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'connected', -- 'connected', 'disconnected', 'error', 'expired'
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_status CHECK (status IN ('connected', 'disconnected', 'error', 'expired'))
);

CREATE INDEX idx_connector_accounts_user ON connector_accounts(user_id);
CREATE INDEX idx_connector_accounts_connector ON connector_accounts(connector_id);
CREATE INDEX idx_connector_accounts_default ON connector_accounts(is_default);
CREATE INDEX idx_connector_accounts_status ON connector_accounts(status);

-- Capability contracts (dry-run previews)
CREATE TABLE IF NOT EXISTS capability_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  capability_id TEXT NOT NULL,
  connector_id TEXT NOT NULL,
  action TEXT NOT NULL,
  input_schema JSONB NOT NULL,
  output_schema JSONB NOT NULL,
  risk_level TEXT NOT NULL, -- 'low', 'medium', 'high'
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  rate_limit JSONB, -- { requestsPerMinute, requestsPerHour, requestsPerDay }
  idempotent BOOLEAN NOT NULL DEFAULT false,
  reversible BOOLEAN NOT NULL DEFAULT false,
  estimated_duration_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_risk_level CHECK (risk_level IN ('low', 'medium', 'high'))
);

CREATE INDEX idx_capability_contracts_capability ON capability_contracts(capability_id);
CREATE INDEX idx_capability_contracts_connector ON capability_contracts(connector_id);
CREATE INDEX idx_capability_contracts_action ON capability_contracts(action);

-- Dry-run previews
CREATE TABLE IF NOT EXISTS dry_run_previews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  capability_id TEXT NOT NULL,
  connector_id TEXT NOT NULL,
  input JSONB NOT NULL,
  preview JSONB NOT NULL, -- Full preview object
  proof_preview JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_dry_run_previews_user ON dry_run_previews(user_id);
CREATE INDEX idx_dry_run_previews_capability ON dry_run_previews(capability_id);
CREATE INDEX idx_dry_run_previews_connector ON dry_run_previews(connector_id);
CREATE INDEX idx_dry_run_previews_created ON dry_run_previews(created_at);

-- RLS Policies
ALTER TABLE connector_health_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE connector_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE capability_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE dry_run_previews ENABLE ROW LEVEL SECURITY;

-- Users can only access their own health checks
CREATE POLICY "Users can view their own health checks"
  ON connector_health_checks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert health checks"
  ON connector_health_checks FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own accounts
CREATE POLICY "Users can view their own accounts"
  ON connector_accounts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own accounts"
  ON connector_accounts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own accounts"
  ON connector_accounts FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own accounts"
  ON connector_accounts FOR DELETE
  USING (auth.uid() = user_id);

-- Capability contracts are public (read-only for users)
CREATE POLICY "Users can view capability contracts"
  ON capability_contracts FOR SELECT
  USING (true);

CREATE POLICY "System can manage capability contracts"
  ON capability_contracts FOR ALL
  USING (true); -- System manages contracts

-- Users can only access their own dry-run previews
CREATE POLICY "Users can view their own dry-run previews"
  ON dry_run_previews FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own dry-run previews"
  ON dry_run_previews FOR INSERT
  WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 062_always_on_trust.sql
-- PHASE 7: Always-On Trust
-- Tables for trust violations, rollbacks, and trust signals

-- Trust violations log
CREATE TABLE IF NOT EXISTS trust_violations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  violation_type TEXT NOT NULL, -- 'constitution', 'proof', 'hallucination', 'execution'
  severity TEXT NOT NULL, -- 'critical', 'high', 'medium', 'low'
  message TEXT NOT NULL,
  context JSONB,
  layer TEXT NOT NULL, -- 'router', 'planner', 'executor', 'content'
  action_id TEXT,
  plan_id TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_violation_type CHECK (violation_type IN ('constitution', 'proof', 'hallucination', 'execution')),
  CONSTRAINT valid_severity CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  CONSTRAINT valid_layer CHECK (layer IN ('router', 'planner', 'executor', 'content'))
);

CREATE INDEX idx_trust_violations_user ON trust_violations(user_id);
CREATE INDEX idx_trust_violations_type ON trust_violations(violation_type);
CREATE INDEX idx_trust_violations_severity ON trust_violations(severity);
CREATE INDEX idx_trust_violations_layer ON trust_violations(layer);
CREATE INDEX idx_trust_violations_detected ON trust_violations(detected_at);

-- Trust rollbacks log
CREATE TABLE IF NOT EXISTS trust_rollbacks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  violation_id UUID REFERENCES trust_violations(id) ON DELETE SET NULL,
  violation_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  message TEXT NOT NULL,
  context JSONB,
  rollback_action TEXT,
  success BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_violation_type CHECK (violation_type IN ('constitution', 'proof', 'hallucination', 'execution')),
  CONSTRAINT valid_severity CHECK (severity IN ('critical', 'high', 'medium', 'low'))
);

CREATE INDEX idx_trust_rollbacks_user ON trust_rollbacks(user_id);
CREATE INDEX idx_trust_rollbacks_violation ON trust_rollbacks(violation_id);
CREATE INDEX idx_trust_rollbacks_created ON trust_rollbacks(created_at);

-- Trust signals (for user-facing trust indicators)
CREATE TABLE IF NOT EXISTS trust_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT,
  plan_id TEXT,
  content_hash TEXT, -- Hash of content for content-level signals
  why_i_did_this TEXT,
  proof_available BOOLEAN NOT NULL DEFAULT false,
  proof_link TEXT,
  can_undo BOOLEAN NOT NULL DEFAULT false,
  undo_action TEXT,
  confidence TEXT NOT NULL DEFAULT 'medium', -- 'high', 'medium', 'low'
  uncertainty_disclosed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_confidence CHECK (confidence IN ('high', 'medium', 'low'))
);

CREATE INDEX idx_trust_signals_user ON trust_signals(user_id);
CREATE INDEX idx_trust_signals_action ON trust_signals(action_id);
CREATE INDEX idx_trust_signals_plan ON trust_signals(plan_id);

-- Hallucination detection log
CREATE TABLE IF NOT EXISTS hallucination_detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content_hash TEXT NOT NULL, -- Hash of content that was checked
  content_preview TEXT, -- First 500 chars for reference
  detected BOOLEAN NOT NULL,
  reason TEXT,
  severity TEXT, -- 'critical', 'high', 'medium', 'low'
  examples TEXT[], -- Examples of hallucinations found
  layer TEXT NOT NULL, -- 'router', 'planner', 'executor', 'content'
  corrected BOOLEAN NOT NULL DEFAULT false,
  corrected_content_hash TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_severity CHECK (severity IS NULL OR severity IN ('critical', 'high', 'medium', 'low')),
  CONSTRAINT valid_layer CHECK (layer IN ('router', 'planner', 'executor', 'content'))
);

CREATE INDEX idx_hallucination_detections_user ON hallucination_detections(user_id);
CREATE INDEX idx_hallucination_detections_detected ON hallucination_detections(detected);
CREATE INDEX idx_hallucination_detections_layer ON hallucination_detections(layer);
CREATE INDEX idx_hallucination_detections_created ON hallucination_detections(detected_at);

-- RLS Policies
ALTER TABLE trust_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE trust_rollbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE trust_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE hallucination_detections ENABLE ROW LEVEL SECURITY;

-- Users can only access their own trust violations
CREATE POLICY "Users can view their own trust violations"
  ON trust_violations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert trust violations"
  ON trust_violations FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own rollbacks
CREATE POLICY "Users can view their own rollbacks"
  ON trust_rollbacks FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert rollbacks"
  ON trust_rollbacks FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own trust signals
CREATE POLICY "Users can view their own trust signals"
  ON trust_signals FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert trust signals"
  ON trust_signals FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own hallucination detections
CREATE POLICY "Users can view their own hallucination detections"
  ON hallucination_detections FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert hallucination detections"
  ON hallucination_detections FOR INSERT
  WITH CHECK (true); -- System can insert for any user



-- ============================================

-- Migration: 063_production_hardening.sql
-- PHASE 9: Production Hardening
-- Tables for observability, error recovery, performance monitoring, and resilience

-- Production metrics
CREATE TABLE IF NOT EXISTS production_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  value REAL NOT NULL,
  unit TEXT NOT NULL,
  tags JSONB NOT NULL DEFAULT '{}',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_production_metrics_name ON production_metrics(name);
CREATE INDEX idx_production_metrics_timestamp ON production_metrics(timestamp);
CREATE INDEX idx_production_metrics_tags ON production_metrics USING GIN(tags);

-- Production traces
CREATE TABLE IF NOT EXISTS production_traces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id TEXT NOT NULL,
  span_id TEXT NOT NULL,
  parent_span_id TEXT,
  operation TEXT NOT NULL,
  service TEXT NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ,
  duration INTEGER, -- milliseconds
  tags JSONB NOT NULL DEFAULT '{}',
  logs JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_production_traces_trace_id ON production_traces(trace_id);
CREATE INDEX idx_production_traces_span_id ON production_traces(span_id);
CREATE INDEX idx_production_traces_operation ON production_traces(operation);
CREATE INDEX idx_production_traces_service ON production_traces(service);
CREATE INDEX idx_production_traces_start_time ON production_traces(start_time);

-- Production logs
CREATE TABLE IF NOT EXISTS production_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  level TEXT NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error', 'fatal')),
  message TEXT NOT NULL,
  service TEXT NOT NULL,
  trace_id TEXT,
  span_id TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  fields JSONB NOT NULL DEFAULT '{}',
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_production_logs_level ON production_logs(level);
CREATE INDEX idx_production_logs_service ON production_logs(service);
CREATE INDEX idx_production_logs_trace_id ON production_logs(trace_id);
CREATE INDEX idx_production_logs_timestamp ON production_logs(timestamp);
CREATE INDEX idx_production_logs_user_id ON production_logs(user_id);

-- Recovery attempts
CREATE TABLE IF NOT EXISTS recovery_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  service TEXT NOT NULL,
  operation TEXT NOT NULL,
  error_type TEXT NOT NULL,
  error_message TEXT NOT NULL,
  strategy_type TEXT NOT NULL,
  strategy_action TEXT NOT NULL,
  retry_count INTEGER NOT NULL DEFAULT 0,
  retry_after INTEGER, -- seconds
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_recovery_attempts_service ON recovery_attempts(service);
CREATE INDEX idx_recovery_attempts_operation ON recovery_attempts(operation);
CREATE INDEX idx_recovery_attempts_strategy_type ON recovery_attempts(strategy_type);
CREATE INDEX idx_recovery_attempts_created_at ON recovery_attempts(created_at);

-- Circuit breakers
CREATE TABLE IF NOT EXISTS circuit_breakers (
  service TEXT NOT NULL,
  operation TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('closed', 'open', 'half-open')),
  failure_count INTEGER NOT NULL DEFAULT 0,
  opened_at TIMESTAMPTZ,
  half_open_attempts INTEGER NOT NULL DEFAULT 0,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (service, operation)
);

CREATE INDEX idx_circuit_breakers_state ON circuit_breakers(state);
CREATE INDEX idx_circuit_breakers_service ON circuit_breakers(service);

-- Escalation tickets
CREATE TABLE IF NOT EXISTS escalation_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  service TEXT NOT NULL,
  operation TEXT NOT NULL,
  error_type TEXT NOT NULL,
  error_message TEXT NOT NULL,
  strategy_type TEXT NOT NULL,
  strategy_action TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_escalation_tickets_status ON escalation_tickets(status);
CREATE INDEX idx_escalation_tickets_priority ON escalation_tickets(priority);
CREATE INDEX idx_escalation_tickets_service ON escalation_tickets(service);
CREATE INDEX idx_escalation_tickets_created_at ON escalation_tickets(created_at);

-- Performance thresholds
CREATE TABLE IF NOT EXISTS performance_thresholds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metric TEXT NOT NULL UNIQUE,
  warning REAL NOT NULL,
  critical REAL NOT NULL,
  "window" TEXT NOT NULL, -- e.g., '5m', '1h', '24h'
  aggregation TEXT NOT NULL CHECK (aggregation IN ('avg', 'p95', 'p99', 'max')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_performance_thresholds_metric ON performance_thresholds(metric);

-- Performance alerts
CREATE TABLE IF NOT EXISTS performance_alerts (
  id TEXT PRIMARY KEY,
  metric TEXT NOT NULL,
  threshold REAL NOT NULL,
  current_value REAL NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'warning', 'info')),
  message TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  acknowledged BOOLEAN NOT NULL DEFAULT false,
  acknowledged_at TIMESTAMPTZ
);

CREATE INDEX idx_performance_alerts_severity ON performance_alerts(severity);
CREATE INDEX idx_performance_alerts_acknowledged ON performance_alerts(acknowledged);
CREATE INDEX idx_performance_alerts_timestamp ON performance_alerts(timestamp);
CREATE INDEX idx_performance_alerts_metric ON performance_alerts(metric);

-- RLS Policies
ALTER TABLE production_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_traces ENABLE ROW LEVEL SECURITY;
ALTER TABLE production_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE recovery_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE circuit_breakers ENABLE ROW LEVEL SECURITY;
ALTER TABLE escalation_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE performance_thresholds ENABLE ROW LEVEL SECURITY;
ALTER TABLE performance_alerts ENABLE ROW LEVEL SECURITY;

-- System can insert metrics/traces/logs for any user
CREATE POLICY "System can insert production metrics"
  ON production_metrics FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can insert production traces"
  ON production_traces FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can insert production logs"
  ON production_logs FOR INSERT
  WITH CHECK (true);

-- Users can view their own recovery attempts
CREATE POLICY "Users can view their own recovery attempts"
  ON recovery_attempts FOR SELECT
  USING (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "System can insert recovery attempts"
  ON recovery_attempts FOR INSERT
  WITH CHECK (true);

-- System can manage circuit breakers
CREATE POLICY "System can manage circuit breakers"
  ON circuit_breakers FOR ALL
  USING (true);

-- Users can view their own escalation tickets
CREATE POLICY "Users can view their own escalation tickets"
  ON escalation_tickets FOR SELECT
  USING (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "System can insert escalation tickets"
  ON escalation_tickets FOR INSERT
  WITH CHECK (true);

-- System can manage performance thresholds
CREATE POLICY "System can manage performance thresholds"
  ON performance_thresholds FOR ALL
  USING (true);

-- System can manage performance alerts
CREATE POLICY "System can manage performance alerts"
  ON performance_alerts FOR ALL
  USING (true);

-- Insert default performance thresholds
INSERT INTO performance_thresholds (metric, warning, critical, "window", aggregation)
VALUES
  ('operation.router.duration', 500, 1000, '5m', 'p95'),
  ('operation.planner.duration', 2000, 5000, '5m', 'p95'),
  ('operation.executor.duration', 3000, 10000, '5m', 'p95'),
  ('errors.total', 10, 50, '5m', 'avg'),
  ('operation.*.failure', 5, 20, '5m', 'avg')
ON CONFLICT (metric) DO NOTHING;



-- ============================================

-- Migration: 064_local_operator_prod.sql
-- PHASE 2: Production-Grade Local Operator
-- Enhanced tables for pairing, step replay, and proof packs

-- Pairing codes (for QR/code pairing flow)
CREATE TABLE IF NOT EXISTS local_operator_pairing_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(code)
);

CREATE INDEX idx_pairing_codes_code ON local_operator_pairing_codes(code);
CREATE INDEX idx_pairing_codes_user ON local_operator_pairing_codes(user_id);
CREATE INDEX idx_pairing_codes_expires ON local_operator_pairing_codes(expires_at);

-- Step replays (for idempotency and "already done" detection)
CREATE TABLE IF NOT EXISTS local_operator_step_replays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  step_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  action_data JSONB NOT NULL,
  proof_data JSONB NOT NULL,
  already_done BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, idempotency_key)
);

CREATE INDEX idx_step_replays_user ON local_operator_step_replays(user_id);
CREATE INDEX idx_step_replays_idempotency ON local_operator_step_replays(idempotency_key);
CREATE INDEX idx_step_replays_step ON local_operator_step_replays(step_id);
CREATE INDEX idx_step_replays_already_done ON local_operator_step_replays(already_done);

-- Proof packs (enhanced proof storage)
CREATE TABLE IF NOT EXISTS local_operator_proof_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL,
  url TEXT NOT NULL,
  title TEXT NOT NULL,
  screenshot TEXT, -- base64 encoded
  screenshot_hash TEXT, -- SHA-256 hash
  dom_snapshot TEXT, -- Full DOM
  dom_hash TEXT, -- SHA-256 hash
  dom_snapshot_preview TEXT, -- First 1000 chars
  result_url TEXT,
  result_title TEXT,
  already_done BOOLEAN NOT NULL DEFAULT false,
  captcha_detected BOOLEAN NOT NULL DEFAULT false,
  approval_required BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_proof_packs_user ON local_operator_proof_packs(user_id);
CREATE INDEX idx_proof_packs_action ON local_operator_proof_packs(action_id);
CREATE INDEX idx_proof_packs_idempotency ON local_operator_proof_packs(idempotency_key);
CREATE INDEX idx_proof_packs_timestamp ON local_operator_proof_packs(timestamp);

-- RLS Policies
ALTER TABLE local_operator_pairing_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE local_operator_step_replays ENABLE ROW LEVEL SECURITY;
ALTER TABLE local_operator_proof_packs ENABLE ROW LEVEL SECURITY;

-- Users can only access their own pairing codes
CREATE POLICY "Users can view their own pairing codes"
  ON local_operator_pairing_codes FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert pairing codes"
  ON local_operator_pairing_codes FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own step replays
CREATE POLICY "Users can view their own step replays"
  ON local_operator_step_replays FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert step replays"
  ON local_operator_step_replays FOR INSERT
  WITH CHECK (true); -- System can insert for any user

-- Users can only access their own proof packs
CREATE POLICY "Users can view their own proof packs"
  ON local_operator_proof_packs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert proof packs"
  ON local_operator_proof_packs FOR INSERT
  WITH CHECK (true); -- System can insert for any user



-- ============================================

-- Migration: 065_research_runs_prod.sql
-- PHASE 3: Evidence-Grade Research Runtime
-- Enhanced tables for research run storage and rerun capability

-- Research runs (for storing and rerunning research)
CREATE TABLE IF NOT EXISTS research_runs (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  brief JSONB NOT NULL, -- EvidenceGradeResearchBrief
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  can_rerun BOOLEAN NOT NULL DEFAULT true
);

CREATE INDEX idx_research_runs_user ON research_runs(user_id);
CREATE INDEX idx_research_runs_created ON research_runs(created_at DESC);
CREATE INDEX idx_research_runs_query ON research_runs(query);

-- Research proof anchors (for evidence-grade verification)
CREATE TABLE IF NOT EXISTS research_proof_anchors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  research_id TEXT NOT NULL REFERENCES research_runs(id) ON DELETE CASCADE,
  claim_id TEXT NOT NULL,
  source_ids TEXT[] NOT NULL,
  source_urls TEXT[] NOT NULL,
  source_titles TEXT[] NOT NULL,
  extracted_at TIMESTAMPTZ NOT NULL,
  verification_hash TEXT NOT NULL,
  triangulation_score REAL NOT NULL,
  confidence REAL NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_proof_anchors_research ON research_proof_anchors(research_id);
CREATE INDEX idx_proof_anchors_claim ON research_proof_anchors(claim_id);
CREATE INDEX idx_proof_anchors_verification ON research_proof_anchors(verification_hash);

-- RLS Policies
ALTER TABLE research_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_proof_anchors ENABLE ROW LEVEL SECURITY;

-- Users can only access their own research runs
CREATE POLICY "Users can view their own research runs"
  ON research_runs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own research runs"
  ON research_runs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own research runs"
  ON research_runs FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can only access proof anchors for their research runs
CREATE POLICY "Users can view proof anchors for their research"
  ON research_proof_anchors FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM research_runs
      WHERE research_runs.id = research_proof_anchors.research_id
      AND research_runs.user_id = auth.uid()
    )
  );

CREATE POLICY "System can insert proof anchors"
  ON research_proof_anchors FOR INSERT
  WITH CHECK (true); -- System can insert for any research run



-- ============================================

-- Migration: 066_world_model_prod.sql
-- PHASE 4: Production-Grade World Model Engine
-- Enhanced tables for gentle clarification and extended entity types

-- Gentle Clarifications (for contradiction resolution)
CREATE TABLE IF NOT EXISTS world_gentle_clarifications (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contradiction_id TEXT NOT NULL REFERENCES world_contradictions(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  options JSONB DEFAULT '[]',
  suggested_resolution TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  presented_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_gentle_clarifications_user ON world_gentle_clarifications(user_id);
CREATE INDEX idx_gentle_clarifications_contradiction ON world_gentle_clarifications(contradiction_id);
CREATE INDEX idx_gentle_clarifications_resolved ON world_gentle_clarifications(resolved_at);

-- Update world_beliefs to support extended entity types
ALTER TABLE world_beliefs 
  DROP CONSTRAINT IF EXISTS world_beliefs_entity_type_check;

ALTER TABLE world_beliefs
  ADD CONSTRAINT world_beliefs_entity_type_check 
  CHECK (entity_type IN (
    'user', 'business', 'offers', 'icp', 'contacts', 'projects', 
    'constraints', 'person', 'risk', 'preference', 'fact'
  ));

-- Add fields for enhanced beliefs
ALTER TABLE world_beliefs
  ADD COLUMN IF NOT EXISTS related_entities TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS importance TEXT CHECK (importance IN ('critical', 'high', 'medium', 'low'));

CREATE INDEX idx_world_beliefs_importance ON world_beliefs(importance);
CREATE INDEX idx_world_beliefs_tags ON world_beliefs USING GIN(tags);

-- RLS Policies
ALTER TABLE world_gentle_clarifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own gentle clarifications"
  ON world_gentle_clarifications FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own gentle clarifications"
  ON world_gentle_clarifications FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own gentle clarifications"
  ON world_gentle_clarifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 067_user_constitution_prod.sql
-- PHASE 5: Production-Grade User Constitution
-- Enhanced tables for violation tracking and rollback

-- User Rule Violations (for tracking violations and rollbacks)
CREATE TABLE IF NOT EXISTS user_rule_violations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  rule_id UUID NOT NULL REFERENCES user_rules(id) ON DELETE CASCADE,
  rule_text TEXT NOT NULL,
  violation_type TEXT NOT NULL CHECK (violation_type IN ('execution', 'content', 'tone', 'safety')),
  severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
  context TEXT NOT NULL,
  rollback_performed BOOLEAN NOT NULL DEFAULT false,
  apology_message TEXT NOT NULL,
  fix_confirmation TEXT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX idx_rule_violations_user ON user_rule_violations(user_id);
CREATE INDEX idx_rule_violations_rule ON user_rule_violations(rule_id);
CREATE INDEX idx_rule_violations_severity ON user_rule_violations(severity);
CREATE INDEX idx_rule_violations_detected ON user_rule_violations(detected_at DESC);

-- RLS Policies
ALTER TABLE user_rule_violations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own rule violations"
  ON user_rule_violations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert rule violations"
  ON user_rule_violations FOR INSERT
  WITH CHECK (true); -- System can insert for any user

CREATE POLICY "Users can update their own rule violations"
  ON user_rule_violations FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 068_retention_loop_prod.sql
-- PHASE 6: Production-Grade Retention Loop + Notifications

-- Notifications Table
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'daily_summary', 'approval_request', 'approval_approved', 'approval_denied',
    'incident', 'goal_completed', 'goal_blocked', 'action_completed', 'action_failed', 'reminder'
  )),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  channels TEXT[] NOT NULL DEFAULT ARRAY['in_app']::TEXT[],
  metadata JSONB DEFAULT '{}',
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ
);

CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(user_id, read) WHERE read = false;
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);
CREATE INDEX idx_notifications_type ON notifications(type);

-- Incident Messages Table
CREATE TABLE IF NOT EXISTS incident_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_required BOOLEAN NOT NULL DEFAULT false,
  action_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  acknowledged_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_messages_user_id ON incident_messages(user_id);
CREATE INDEX idx_incident_messages_severity ON incident_messages(severity);
CREATE INDEX idx_incident_messages_acknowledged ON incident_messages(user_id, acknowledged_at) WHERE acknowledged_at IS NULL;

-- Undoable Actions Table
CREATE TABLE IF NOT EXISTS undoable_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  action_id TEXT NOT NULL,
  undo_action TEXT NOT NULL,
  undo_data JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  undone_at TIMESTAMPTZ
);

CREATE INDEX idx_undoable_actions_user_id ON undoable_actions(user_id);
CREATE INDEX idx_undoable_actions_action_id ON undoable_actions(action_type, action_id);
CREATE INDEX idx_undoable_actions_expires ON undoable_actions(expires_at) WHERE undone_at IS NULL;

-- Daily Summaries Table (for caching)
CREATE TABLE IF NOT EXISTS daily_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  in_progress INTEGER NOT NULL DEFAULT 0,
  blocked INTEGER NOT NULL DEFAULT 0,
  time_saved INTEGER NOT NULL DEFAULT 0, -- minutes
  summary_text TEXT NOT NULL,
  highlights TEXT[] DEFAULT '{}',
  next_actions TEXT[] DEFAULT '{}',
  top_actions JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, date)
);

CREATE INDEX idx_daily_summaries_user_date ON daily_summaries(user_id, date DESC);

-- RLS Policies
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE incident_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE undoable_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_summaries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
  ON notifications FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
  ON notifications FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "System can insert notifications"
  ON notifications FOR INSERT
  WITH CHECK (true); -- System can insert for any user

CREATE POLICY "Users can view their own incident messages"
  ON incident_messages FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own incident messages"
  ON incident_messages FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "System can insert incident messages"
  ON incident_messages FOR INSERT
  WITH CHECK (true); -- System can insert for any user

CREATE POLICY "Users can view their own undoable actions"
  ON undoable_actions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own undoable actions"
  ON undoable_actions FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "System can insert undoable actions"
  ON undoable_actions FOR INSERT
  WITH CHECK (true); -- System can insert for any user

CREATE POLICY "Users can view their own daily summaries"
  ON daily_summaries FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own daily summaries"
  ON daily_summaries FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own daily summaries"
  ON daily_summaries FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

COMMENT ON TABLE notifications IS 'User notifications across email, in-app, and push channels';
COMMENT ON TABLE incident_messages IS 'Incident messages for critical system events';
COMMENT ON TABLE undoable_actions IS 'Actions that can be undone within expiration window';
COMMENT ON TABLE daily_summaries IS 'Cached daily summaries for users';



-- ============================================

-- Migration: 069_enterprise_teams_prod.sql
-- PHASE 7: Production-Grade Enterprise / Teams Moat
-- Enhanced RBAC, audit logs, and export functionality

-- Workspace Audit Logs (tamper-evident)
CREATE TABLE IF NOT EXISTS workspace_audit_logs (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata JSONB DEFAULT '{}',
  hash TEXT NOT NULL, -- SHA256 hash of event
  previous_hash TEXT, -- Hash of previous event (for chaining)
  chain_hash TEXT NOT NULL, -- Hash of entire chain
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workspace_audit_logs_workspace ON workspace_audit_logs(workspace_id, created_at DESC);
CREATE INDEX idx_workspace_audit_logs_user ON workspace_audit_logs(user_id);
CREATE INDEX idx_workspace_audit_logs_action ON workspace_audit_logs(action);
CREATE INDEX idx_workspace_audit_logs_resource ON workspace_audit_logs(resource_type, resource_id);
CREATE INDEX idx_workspace_audit_logs_chain ON workspace_audit_logs(chain_hash);

-- Audit Exports (tamper-evident export records)
CREATE TABLE IF NOT EXISTS audit_exports (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  export_hash TEXT NOT NULL, -- SHA256 hash of export
  exported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  exported_by TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_count INTEGER NOT NULL,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_audit_exports_workspace ON audit_exports(workspace_id, exported_at DESC);
CREATE INDEX idx_audit_exports_hash ON audit_exports(export_hash);

-- Enhanced workspace_members with better RBAC support
ALTER TABLE workspace_members
  ADD COLUMN IF NOT EXISTS custom_permissions TEXT[] DEFAULT '{}';

-- RLS Policies
ALTER TABLE workspace_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_exports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view audit logs in their workspaces"
  ON workspace_audit_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = workspace_audit_logs.workspace_id
      AND workspace_members.user_id = auth.uid()::text
    )
  );

CREATE POLICY "System can insert audit logs"
  ON workspace_audit_logs FOR INSERT
  WITH CHECK (true); -- System inserts

CREATE POLICY "Users with audit.export permission can view exports"
  ON audit_exports FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = audit_exports.workspace_id
      AND workspace_members.user_id = auth.uid()::text
      AND (
        workspace_members.role IN ('owner', 'admin') OR
        'audit.export' = ANY(workspace_members.custom_permissions)
      )
    )
  );

CREATE POLICY "Users with audit.export permission can create exports"
  ON audit_exports FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM workspace_members
      WHERE workspace_members.workspace_id = audit_exports.workspace_id
      AND workspace_members.user_id = auth.uid()::text
      AND (
        workspace_members.role IN ('owner', 'admin') OR
        'audit.export' = ANY(workspace_members.custom_permissions)
      )
    )
  );

-- Function to verify audit chain integrity
CREATE OR REPLACE FUNCTION verify_audit_chain(workspace_id_param TEXT)
RETURNS TABLE (
  log_id TEXT,
  is_valid BOOLEAN,
  violation_reason TEXT
) AS $$
DECLARE
  prev_hash TEXT := '';
  current_hash TEXT;
  expected_chain_hash TEXT;
BEGIN
  FOR log_id, current_hash, expected_chain_hash IN
    SELECT id, hash, chain_hash
    FROM workspace_audit_logs
    WHERE workspace_id = workspace_id_param
    ORDER BY created_at ASC
  LOOP
    -- Calculate expected chain hash
    DECLARE
      chain_string TEXT := prev_hash || current_hash;
      calculated_hash TEXT;
    BEGIN
      -- Note: SHA256 calculation would need to be done in application code
      -- This is a placeholder for the logic
      calculated_hash := encode(digest(chain_string, 'sha256'), 'hex');
      
      IF calculated_hash != expected_chain_hash THEN
        RETURN QUERY SELECT log_id, false, 'Chain hash mismatch'::TEXT;
      ELSE
        RETURN QUERY SELECT log_id, true, NULL::TEXT;
      END IF;
      
      prev_hash := expected_chain_hash;
    END;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE workspace_audit_logs IS 'Tamper-evident audit logs for workspace actions';
COMMENT ON TABLE audit_exports IS 'Tamper-evident audit export records';
COMMENT ON FUNCTION verify_audit_chain IS 'Verify integrity of audit log chain';



-- ============================================

-- Migration: 070_risk_intelligence.sql
-- PHASE B: Risk Intelligence
-- Store risk assessments and acceptances

CREATE TABLE IF NOT EXISTS risk_assessments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assessment_id TEXT NOT NULL,
  domain TEXT NOT NULL CHECK (domain IN ('financial', 'legal', 'compliance', 'reputation', 'operational', 'low_risk')),
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  requires_confirmation BOOLEAN NOT NULL DEFAULT false,
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  risk_explanation TEXT NOT NULL,
  mitigation_steps JSONB,
  examples JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS risk_acceptances (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assessment_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  severity TEXT NOT NULL,
  accepted BOOLEAN NOT NULL,
  explanation TEXT,
  risk_explanation TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_risk_assessments_user_id ON risk_assessments(user_id);
CREATE INDEX IF NOT EXISTS idx_risk_assessments_assessment_id ON risk_assessments(assessment_id);
CREATE INDEX IF NOT EXISTS idx_risk_acceptances_user_id ON risk_acceptances(user_id);
CREATE INDEX IF NOT EXISTS idx_risk_acceptances_assessment_id ON risk_acceptances(assessment_id);

-- RLS
ALTER TABLE risk_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE risk_acceptances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own risk assessments"
  ON risk_assessments FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own risk assessments"
  ON risk_assessments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can view their own risk acceptances"
  ON risk_acceptances FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own risk acceptances"
  ON risk_acceptances FOR INSERT
  WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 071_action_reversal.sql
-- PHASE C: Action Reversal & Mitigation Engine
-- Store action reversibility and reversal attempts

CREATE TABLE IF NOT EXISTS action_reversals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_id TEXT NOT NULL,
  step_id TEXT NOT NULL,
  reversibility TEXT NOT NULL CHECK (reversibility IN ('reversible', 'irreversible', 'partially_reversible')),
  reversal_instructions JSONB,
  mitigation_plan JSONB,
  proof_of_rollback JSONB,
  reversed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS execution_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  step_id TEXT NOT NULL,
  description TEXT NOT NULL,
  required_capabilities JSONB NOT NULL,
  execution_mode TEXT NOT NULL,
  proof JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_action_reversals_user_id ON action_reversals(user_id);
CREATE INDEX IF NOT EXISTS idx_action_reversals_action_id ON action_reversals(action_id);
CREATE INDEX IF NOT EXISTS idx_action_reversals_reversibility ON action_reversals(reversibility);
CREATE INDEX IF NOT EXISTS idx_execution_actions_user_id ON execution_actions(user_id);
CREATE INDEX IF NOT EXISTS idx_execution_actions_step_id ON execution_actions(step_id);

-- RLS
ALTER TABLE action_reversals ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own action reversals"
  ON action_reversals FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own action reversals"
  ON action_reversals FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own action reversals"
  ON action_reversals FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own execution actions"
  ON execution_actions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own execution actions"
  ON execution_actions FOR INSERT
  WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 072_chaos_hardening.sql
-- PHASE H: Real-World Chaos Hardening
-- Store execution states and snapshots for recovery

CREATE TABLE IF NOT EXISTS execution_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  execution_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'paused', 'completed', 'failed', 'cancelled')),
  current_step TEXT,
  completed_steps JSONB DEFAULT '[]'::jsonb,
  failed_steps JSONB DEFAULT '[]'::jsonb,
  state_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS execution_state_snapshots (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  execution_id TEXT NOT NULL,
  state_snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_execution_states_user_id ON execution_states(user_id);
CREATE INDEX IF NOT EXISTS idx_execution_states_execution_id ON execution_states(execution_id);
CREATE INDEX IF NOT EXISTS idx_execution_states_status ON execution_states(status);
CREATE INDEX IF NOT EXISTS idx_execution_state_snapshots_user_id ON execution_state_snapshots(user_id);
CREATE INDEX IF NOT EXISTS idx_execution_state_snapshots_execution_id ON execution_state_snapshots(execution_id);

-- Add idempotency key to execution_actions
ALTER TABLE execution_actions ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
CREATE INDEX IF NOT EXISTS idx_execution_actions_idempotency_key ON execution_actions(idempotency_key);

-- RLS
ALTER TABLE execution_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE execution_state_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own execution states"
  ON execution_states FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own execution states"
  ON execution_states FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own execution states"
  ON execution_states FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own execution state snapshots"
  ON execution_state_snapshots FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own execution state snapshots"
  ON execution_state_snapshots FOR INSERT
  WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 073_confidence_dial.sql
-- PHASE D: Confidence Dial
-- Store user confidence level preferences

CREATE TABLE IF NOT EXISTS user_confidence_dial (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  level TEXT NOT NULL CHECK (level IN ('conservative', 'standard', 'aggressive')) DEFAULT 'standard',
  inferred BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_confidence_dial_user_id ON user_confidence_dial(user_id);

-- RLS
ALTER TABLE user_confidence_dial ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own confidence dial"
  ON user_confidence_dial FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own confidence dial"
  ON user_confidence_dial FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own confidence dial"
  ON user_confidence_dial FOR UPDATE
  USING (auth.uid() = user_id);



-- ============================================

-- Migration: 074_memory_correction.sql
-- PHASE E: Memory Correction & Forgiveness
-- Store memory corrections and versioning

CREATE TABLE IF NOT EXISTS memory_corrections (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_belief_id TEXT NOT NULL,
  correction_type TEXT NOT NULL CHECK (correction_type IN ('forget', 'correct', 'update')),
  correction TEXT NOT NULL,
  new_value JSONB,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Add versioning columns to world_model_beliefs if not exists
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS previous_version_id TEXT;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS forgotten BOOLEAN DEFAULT false;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS forgotten_at TIMESTAMPTZ;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS forgotten_reason TEXT;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS superseded BOOLEAN DEFAULT false;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS superseded_at TIMESTAMPTZ;
ALTER TABLE world_model_beliefs ADD COLUMN IF NOT EXISTS superseded_by_version INTEGER;

CREATE INDEX IF NOT EXISTS idx_memory_corrections_user_id ON memory_corrections(user_id);
CREATE INDEX IF NOT EXISTS idx_memory_corrections_belief_id ON memory_corrections(original_belief_id);
CREATE INDEX IF NOT EXISTS idx_world_model_beliefs_version ON world_model_beliefs(version);
CREATE INDEX IF NOT EXISTS idx_world_model_beliefs_forgotten ON world_model_beliefs(forgotten);

-- RLS
ALTER TABLE memory_corrections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own memory corrections"
  ON memory_corrections FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own memory corrections"
  ON memory_corrections FOR INSERT
  WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 075_onboarding.sql
-- PHASE G: Onboarding & First-Time Magic
-- Track user onboarding progress

CREATE TABLE IF NOT EXISTS user_onboarding (
  user_id TEXT PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  completed_first_task BOOLEAN DEFAULT false,
  first_task_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_onboarding_user_id ON user_onboarding(user_id);

-- RLS
ALTER TABLE user_onboarding ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own onboarding"
  ON user_onboarding FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own onboarding"
  ON user_onboarding FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own onboarding"
  ON user_onboarding FOR UPDATE
  USING (auth.uid() = user_id);



-- ============================================

-- Migration: 080_responsibility_contracts.sql
-- PHASE 1: Responsibility Contract Engine
-- Extends responsibilities with explicit contracts, KPIs, and verification

-- Responsibility Contracts: Explicit "done means" definitions
CREATE TABLE IF NOT EXISTS public.responsibility_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  -- Contract definition
  objective TEXT NOT NULL, -- Plain language: "Get 10 qualified calls this week"
  authority_scopes JSONB NOT NULL DEFAULT '[]', -- ["email_send", "calendar_write", "crm_read"]
  budget_caps JSONB DEFAULT '{}', -- {money: 100, time: "1 week", risk: "medium"}
  verification_plan JSONB NOT NULL DEFAULT '{}', -- How to confirm done
  persistence TEXT NOT NULL DEFAULT 'once' CHECK (persistence IN ('once', 'ongoing', 'recurring')),
  
  -- SLAs
  target_completion_date TIMESTAMPTZ,
  check_in_frequency INTERVAL, -- How often to verify progress
  
  -- Status
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'failed', 'cancelled')),
  verified_at TIMESTAMPTZ,
  verified_by TEXT, -- 'system' | 'user' | 'third_party'
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_responsibility_contracts_responsibility_id ON public.responsibility_contracts(responsibility_id);
CREATE INDEX idx_responsibility_contracts_user_id ON public.responsibility_contracts(user_id);
CREATE INDEX idx_responsibility_contracts_status ON public.responsibility_contracts(status);

-- Responsibility KPIs: Measurable outcomes
CREATE TABLE IF NOT EXISTS public.responsibility_kpis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.responsibility_contracts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  kpi_key TEXT NOT NULL, -- e.g., "qualified_calls", "emails_sent", "revenue"
  target_value NUMERIC,
  current_value NUMERIC DEFAULT 0,
  unit TEXT, -- "calls", "emails", "dollars"
  
  last_checked_at TIMESTAMPTZ,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  
  UNIQUE(responsibility_id, kpi_key)
);

CREATE INDEX idx_responsibility_kpis_responsibility_id ON public.responsibility_kpis(responsibility_id);
CREATE INDEX idx_responsibility_kpis_contract_id ON public.responsibility_kpis(contract_id);

-- Responsibility Events: Append-only log with proof pointers
CREATE TABLE IF NOT EXISTS public.responsibility_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.responsibility_contracts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  event_type TEXT NOT NULL, -- 'action_taken', 'verification_check', 'kpi_updated', 'state_changed'
  event_data JSONB NOT NULL DEFAULT '{}',
  
  -- Proof pointers
  proof_id UUID, -- References execution_actions.id or other proof sources
  proof_type TEXT, -- 'execution_action', 'browser_snapshot', 'api_response', 'user_confirmation'
  proof_url TEXT, -- Link to proof if external
  
  -- Verification
  verified BOOLEAN DEFAULT false,
  verified_at TIMESTAMPTZ,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_responsibility_events_responsibility_id ON public.responsibility_events(responsibility_id);
CREATE INDEX idx_responsibility_events_contract_id ON public.responsibility_events(contract_id);
CREATE INDEX idx_responsibility_events_event_type ON public.responsibility_events(event_type);
CREATE INDEX idx_responsibility_events_created_at ON public.responsibility_events(created_at DESC);

-- RLS Policies
ALTER TABLE public.responsibility_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responsibility_kpis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responsibility_events ENABLE ROW LEVEL SECURITY;

-- Users can only see their own contracts
CREATE POLICY "Users can view own contracts" ON public.responsibility_contracts
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own contracts" ON public.responsibility_contracts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own contracts" ON public.responsibility_contracts
  FOR UPDATE USING (auth.uid() = user_id);

-- Users can only see their own KPIs
CREATE POLICY "Users can view own KPIs" ON public.responsibility_kpis
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own KPIs" ON public.responsibility_kpis
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own KPIs" ON public.responsibility_kpis
  FOR UPDATE USING (auth.uid() = user_id);

-- Users can only see their own events
CREATE POLICY "Users can view own events" ON public.responsibility_events
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own events" ON public.responsibility_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 081_permissions.sql
-- PHASE 2: Permission Engine
-- Manages permission scopes, constraints, and consent

-- Permission Grants: User permissions for specific scopes
CREATE TABLE IF NOT EXISTS public.permission_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  scope TEXT NOT NULL CHECK (scope IN (
    'email_send', 'email_read',
    'calendar_write', 'calendar_read',
    'crm_read', 'crm_write',
    'payments_read', 'payments_write',
    'ads_manage',
    'social_post',
    'file_upload',
    'web_operator',
    'browser_automation',
    'api_access'
  )),
  
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  
  constraints JSONB DEFAULT '[]', -- Array of PermissionConstraint objects
  context JSONB DEFAULT '{}', -- {responsibilityId?, contractId?, reason?}
  
  approved_by TEXT NOT NULL DEFAULT 'user' CHECK (approved_by IN ('user', 'system', 'policy')),
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_permission_grants_user_id ON public.permission_grants(user_id);
CREATE INDEX idx_permission_grants_scope ON public.permission_grants(scope);
CREATE INDEX idx_permission_grants_expires_at ON public.permission_grants(expires_at) WHERE expires_at IS NOT NULL;

-- RLS Policies
ALTER TABLE public.permission_grants ENABLE ROW LEVEL SECURITY;

-- Users can only see their own grants
CREATE POLICY "Users can view own grants" ON public.permission_grants
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own grants" ON public.permission_grants
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own grants" ON public.permission_grants
  FOR UPDATE USING (auth.uid() = user_id);

-- Add auto_approve_scopes to user_preferences if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_preferences' 
    AND column_name = 'auto_approve_scopes'
  ) THEN
    ALTER TABLE public.user_preferences
    ADD COLUMN auto_approve_scopes TEXT[] DEFAULT '[]';
  END IF;
END $$;



-- ============================================

-- Migration: 082_api_idempotency.sql
-- API Route Idempotency Support
-- PHASE 5: API Hardening - Idempotency on mutations

CREATE TABLE IF NOT EXISTS idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  operation TEXT NOT NULL, -- e.g., 'stop_goal', 'pause_goal', 'update_memory'
  result JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, idempotency_key, operation)
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_user_key ON idempotency_keys(user_id, idempotency_key, operation);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created_at ON idempotency_keys(created_at);

-- RLS Policies
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own idempotency keys"
  ON idempotency_keys FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own idempotency keys"
  ON idempotency_keys FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Cleanup old entries (older than 24 hours)
CREATE OR REPLACE FUNCTION cleanup_old_idempotency_keys()
RETURNS void AS $$
BEGIN
  DELETE FROM idempotency_keys WHERE created_at < NOW() - INTERVAL '24 hours';
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE idempotency_keys IS 'Stores idempotency keys for API mutations to prevent duplicate operations';
COMMENT ON FUNCTION cleanup_old_idempotency_keys IS 'Cleans up idempotency keys older than 24 hours';



-- ============================================

-- Migration: 082_reputation_guard.sql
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



-- ============================================

-- Migration: 083_execution_receipts.sql
-- PHASE A3: Execution Receipts Table
-- Stores receipts for each execution step for better tracking and proof

CREATE TABLE IF NOT EXISTS execution_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id UUID NOT NULL REFERENCES goals(id) ON DELETE CASCADE,
  run_id UUID NOT NULL REFERENCES execution_runs(id) ON DELETE CASCADE,
  step_id TEXT NOT NULL,
  capability TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  proof JSONB,
  result JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_execution_receipts_goal_id ON execution_receipts(goal_id);
CREATE INDEX IF NOT EXISTS idx_execution_receipts_run_id ON execution_receipts(run_id);
CREATE INDEX IF NOT EXISTS idx_execution_receipts_step_id ON execution_receipts(step_id);
CREATE INDEX IF NOT EXISTS idx_execution_receipts_created_at ON execution_receipts(created_at DESC);

-- RLS policies
ALTER TABLE execution_receipts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own execution receipts"
  ON execution_receipts
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM goals
      WHERE goals.id = execution_receipts.goal_id
      AND goals.user_id = auth.uid()
    )
  );

CREATE POLICY "System can insert execution receipts"
  ON execution_receipts
  FOR INSERT
  WITH CHECK (true);



-- ============================================

-- Migration: 083_scheduler_monitors.sql
-- PHASE 3: Scheduler + Monitors
-- Enhanced scheduling with monitors and escalation

-- Responsibility Monitors: Poll events, check KPIs, trigger escalations
CREATE TABLE IF NOT EXISTS public.responsibility_monitors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  monitor_type TEXT NOT NULL CHECK (monitor_type IN ('kpi_threshold', 'event_count', 'time_elapsed', 'custom')),
  condition_json JSONB NOT NULL, -- {operator: '>', value: 10, metric: 'emails_sent'}
  
  check_interval_minutes INTEGER NOT NULL DEFAULT 60,
  next_check_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_checked_at TIMESTAMPTZ,
  
  escalation_action TEXT, -- What to do when triggered
  active BOOLEAN NOT NULL DEFAULT true,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_responsibility_monitors_responsibility_id ON public.responsibility_monitors(responsibility_id);
CREATE INDEX idx_responsibility_monitors_user_id ON public.responsibility_monitors(user_id);
CREATE INDEX idx_responsibility_monitors_next_check_at ON public.responsibility_monitors(next_check_at) WHERE active = true;

-- RLS Policies
ALTER TABLE public.responsibility_monitors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own monitors" ON public.responsibility_monitors
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own monitors" ON public.responsibility_monitors
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own monitors" ON public.responsibility_monitors
  FOR UPDATE USING (auth.uid() = user_id);

-- Add next_run_at to responsibilities if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'responsibilities' 
    AND column_name = 'next_run_at'
  ) THEN
    ALTER TABLE public.responsibilities
    ADD COLUMN next_run_at TIMESTAMPTZ;
  END IF;
END $$;

-- Add paused_at to responsibilities if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'responsibilities' 
    AND column_name = 'paused_at'
  ) THEN
    ALTER TABLE public.responsibilities
    ADD COLUMN paused_at TIMESTAMPTZ;
  END IF;
END $$;

-- Add index for efficient recurring responsibility queries
CREATE INDEX IF NOT EXISTS idx_responsibilities_next_run_at ON public.responsibilities(next_run_at) 
  WHERE cadence IN ('daily', 'weekly', 'monthly', 'forever') AND paused_at IS NULL;



-- ============================================

-- Migration: 084_notifications.sql
-- PHASE 3: Notifications System
-- In-app notifications for value, input required, and incidents

-- Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  
  type TEXT NOT NULL CHECK (type IN (
    'value_created',
    'input_required',
    'risk_incident',
    'milestone_reached',
    'execution_complete',
    'execution_failed'
  )),
  
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  action_label TEXT,
  
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  
  data JSONB DEFAULT '{}',
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX idx_notifications_read ON public.notifications(user_id, read) WHERE read = false;
CREATE INDEX idx_notifications_created_at ON public.notifications(created_at DESC);

-- RLS Policies
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own notifications" ON public.notifications
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update own notifications" ON public.notifications
  FOR UPDATE USING (auth.uid() = user_id);

-- Add notification_preferences to user_preferences if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_preferences' 
    AND column_name = 'notification_preferences'
  ) THEN
    ALTER TABLE public.user_preferences
    ADD COLUMN notification_preferences JSONB DEFAULT '{"disabledTypes": [], "onlyImportant": false, "channels": ["in_app"]}';
  END IF;
END $$;



-- ============================================

-- Migration: 085_enterprise_teams.sql
-- PHASE 7: Enterprise + Teams
-- Workspaces, roles, shared responsibilities, approval chains, audit logs

-- Workspaces
CREATE TABLE IF NOT EXISTS public.workspaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_tier TEXT NOT NULL DEFAULT 'FREE' CHECK (plan_tier IN ('FREE', 'PRO', 'ELITE', 'ENTERPRISE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_workspaces_owner_id ON public.workspaces(owner_id);
CREATE INDEX idx_workspaces_slug ON public.workspaces(slug);

-- Workspace Members
CREATE TABLE IF NOT EXISTS public.workspace_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  invited_by UUID REFERENCES public.users(id),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(workspace_id, user_id)
);

CREATE INDEX idx_workspace_members_workspace_id ON public.workspace_members(workspace_id);
CREATE INDEX idx_workspace_members_user_id ON public.workspace_members(user_id);

-- Shared Responsibilities (team responsibilities)
ALTER TABLE public.responsibilities
ADD COLUMN IF NOT EXISTS workspace_id UUID REFERENCES public.workspaces(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_responsibilities_workspace_id ON public.responsibilities(workspace_id);

-- Approval Chains
CREATE TABLE IF NOT EXISTS public.approval_chains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  responsibility_id UUID REFERENCES public.responsibilities(id) ON DELETE CASCADE,
  approver_user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  required_for TEXT NOT NULL CHECK (required_for IN ('execution', 'high_risk_action', 'budget_exceed', 'custom')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  notes TEXT
);

CREATE INDEX idx_approval_chains_workspace_id ON public.approval_chains(workspace_id);
CREATE INDEX idx_approval_chains_responsibility_id ON public.approval_chains(responsibility_id);
CREATE INDEX idx_approval_chains_approver_user_id ON public.approval_chains(approver_user_id);
CREATE INDEX idx_approval_chains_status ON public.approval_chains(status) WHERE status = 'pending';

-- Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID REFERENCES public.workspaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL, -- 'execution_started', 'execution_completed', 'approval_granted', 'plan_changed', etc.
  resource_type TEXT, -- 'responsibility', 'execution', 'approval', 'workspace', etc.
  resource_id TEXT,
  metadata JSONB DEFAULT '{}',
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_workspace_id ON public.audit_logs(workspace_id);
CREATE INDEX idx_audit_logs_user_id ON public.audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON public.audit_logs(action);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- RLS Policies
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspace_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_chains ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Workspaces: Users can view workspaces they're members of
CREATE POLICY "Users can view own workspaces" ON public.workspaces
  FOR SELECT USING (
    id IN (
      SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()
    ) OR owner_id = auth.uid()
  );

CREATE POLICY "Owners can manage workspaces" ON public.workspaces
  FOR ALL USING (owner_id = auth.uid());

-- Workspace Members: Users can view members of their workspaces
CREATE POLICY "Users can view workspace members" ON public.workspace_members
  FOR SELECT USING (
    workspace_id IN (
      SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can manage members" ON public.workspace_members
  FOR ALL USING (
    workspace_id IN (
      SELECT workspace_id FROM public.workspace_members 
      WHERE user_id = auth.uid() AND role IN ('owner', 'admin')
    )
  );

-- Approval Chains: Users can view approvals they're involved in
CREATE POLICY "Users can view own approvals" ON public.approval_chains
  FOR SELECT USING (
    approver_user_id = auth.uid() OR
    workspace_id IN (
      SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own approvals" ON public.approval_chains
  FOR UPDATE USING (approver_user_id = auth.uid());

-- Audit Logs: Users can view audit logs for their workspaces
CREATE POLICY "Users can view workspace audit logs" ON public.audit_logs
  FOR SELECT USING (
    workspace_id IN (
      SELECT workspace_id FROM public.workspace_members WHERE user_id = auth.uid()
    ) OR workspace_id IS NULL AND user_id = auth.uid()
  );

CREATE POLICY "System can insert audit logs" ON public.audit_logs
  FOR INSERT WITH CHECK (true);



-- ============================================

-- Migration: 086_api_keys.sql
-- PHASE 7: API Keys for Developer Tier
-- API access for ELITE and ENTERPRISE plans

CREATE TABLE IF NOT EXISTS public.api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL UNIQUE, -- SHA-256 hash of API key
  name TEXT NOT NULL,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_api_keys_user_id ON public.api_keys(user_id);
CREATE INDEX idx_api_keys_key_hash ON public.api_keys(key_hash);

-- RLS Policies
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own API keys" ON public.api_keys
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own API keys" ON public.api_keys
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own API keys" ON public.api_keys
  FOR DELETE USING (auth.uid() = user_id);



-- ============================================

-- Migration: 087_notifications_system.sql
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



-- ============================================

-- Migration: 087_viral_growth.sql
-- PHASE 9: Viral Growth & Status
-- Shareable receipts, referrals, status mechanics

-- Shareable Receipts (enhanced receipts with before/after, how it worked)
CREATE TABLE IF NOT EXISTS public.shareable_receipts (
  id TEXT PRIMARY KEY,
  receipt_id TEXT NOT NULL REFERENCES public.outcome_receipts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  task TEXT NOT NULL,
  outcome TEXT NOT NULL,
  time_saved INTEGER NOT NULL, -- minutes
  before_after JSONB, -- {before: string, after: string}
  how_it_worked TEXT,
  actions_completed INTEGER NOT NULL,
  proof_bundle JSONB,
  shareable_url TEXT NOT NULL,
  public_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_shareable_receipts_user_id ON public.shareable_receipts(user_id);
CREATE INDEX idx_shareable_receipts_receipt_id ON public.shareable_receipts(receipt_id);
CREATE INDEX idx_shareable_receipts_public_url ON public.shareable_receipts(public_url);

-- Receipt Shares (track sharing)
CREATE TABLE IF NOT EXISTS public.receipt_shares (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id TEXT NOT NULL REFERENCES public.shareable_receipts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL, -- 'twitter', 'linkedin', 'facebook', 'email', etc.
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_receipt_shares_receipt_id ON public.receipt_shares(receipt_id);
CREATE INDEX idx_receipt_shares_platform ON public.receipt_shares(platform);

-- User Status (operating level, streaks, etc.)
CREATE TABLE IF NOT EXISTS public.user_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE UNIQUE,
  operating_level INTEGER NOT NULL DEFAULT 1 CHECK (operating_level >= 1 AND operating_level <= 10),
  streak_days INTEGER NOT NULL DEFAULT 0,
  total_time_saved INTEGER NOT NULL DEFAULT 0, -- minutes
  total_tasks_completed INTEGER NOT NULL DEFAULT 0,
  handled_while_away INTEGER NOT NULL DEFAULT 0,
  leaderboard_opt_in BOOLEAN NOT NULL DEFAULT false,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_user_status_operating_level ON public.user_status(operating_level DESC);
CREATE INDEX idx_user_status_streak_days ON public.user_status(streak_days DESC);
CREATE INDEX idx_user_status_total_time_saved ON public.user_status(total_time_saved DESC);
CREATE INDEX idx_user_status_leaderboard_opt_in ON public.user_status(leaderboard_opt_in) WHERE leaderboard_opt_in = true;

-- Add leaderboard_opt_in to user_preferences if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_preferences' 
    AND column_name = 'leaderboard_opt_in'
  ) THEN
    ALTER TABLE public.user_preferences
    ADD COLUMN leaderboard_opt_in BOOLEAN DEFAULT false;
  END IF;
END $$;

-- RLS Policies
ALTER TABLE public.shareable_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipt_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_status ENABLE ROW LEVEL SECURITY;

-- Users can view their own shareable receipts
CREATE POLICY "Users can view own shareable receipts" ON public.shareable_receipts
  FOR SELECT USING (auth.uid() = user_id);

-- Public can view shareable receipts via public_url
CREATE POLICY "Public can view shareable receipts" ON public.shareable_receipts
  FOR SELECT USING (true); -- Public receipts are viewable by anyone

-- Users can insert their own receipt shares
CREATE POLICY "Users can insert own receipt shares" ON public.receipt_shares
  FOR INSERT WITH CHECK (auth.uid() = user_id OR user_id IS NULL);

-- Users can view their own status
CREATE POLICY "Users can view own status" ON public.user_status
  FOR SELECT USING (auth.uid() = user_id);

-- Users can update their own status
CREATE POLICY "Users can update own status" ON public.user_status
  FOR UPDATE USING (auth.uid() = user_id);

-- Public can view leaderboard (for opted-in users only)
CREATE POLICY "Public can view leaderboard" ON public.user_status
  FOR SELECT USING (leaderboard_opt_in = true);



-- ============================================

-- Migration: 088_system_settings.sql
-- PHASE 11: System Settings (for kill switch and other system-wide settings)

CREATE TABLE IF NOT EXISTS public.system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_system_settings_key ON public.system_settings(key);

-- RLS: Only service role can access (no user access)
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- No policies - only service role can access
-- This table is for system-wide settings only

-- Insert default kill switch setting
INSERT INTO public.system_settings (key, value, metadata)
VALUES (
  'kill_switch_enabled',
  'false',
  '{"description": "Emergency kill switch to disable all execution", "updated_at": "2024-01-01T00:00:00Z"}'
)
ON CONFLICT (key) DO NOTHING;



-- ============================================

-- Migration: 089_push_subscriptions.sql
-- PHASE: Push Notifications Support
-- Web push subscriptions for mobile and desktop notifications

-- Push Subscriptions Table
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subscription_data JSONB NOT NULL, -- PushSubscription JSON
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX idx_push_subscriptions_user_id ON public.push_subscriptions(user_id);
CREATE INDEX idx_push_subscriptions_enabled ON public.push_subscriptions(user_id, enabled) WHERE enabled = true;

-- RLS Policies
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own push subscriptions" ON public.push_subscriptions
  FOR ALL USING (auth.uid() = user_id);



-- ============================================

-- Migration: 090_universal_permission_engine.sql
-- PHASE 7: Universal Permission Engine + Multi-Account Identity Vault
-- Enables "act-as-user" digital operator with permissioned execution across apps/accounts

-- ============================================================================
-- IDENTITIES: Multi-account identity management
-- ============================================================================

-- User identities (e.g., "Work", "Personal", "Client A")
CREATE TABLE IF NOT EXISTS public.identities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label TEXT NOT NULL, -- "Work", "Personal", "Client A"
  is_default BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB DEFAULT '{}', -- Additional identity context
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, label)
);

CREATE INDEX idx_identities_user_id ON public.identities(user_id);
CREATE INDEX idx_identities_default ON public.identities(user_id, is_default) WHERE is_default = true;

-- Ensure only one default identity per user
CREATE UNIQUE INDEX idx_identities_one_default_per_user ON public.identities(user_id) WHERE is_default = true;

-- ============================================================================
-- CONNECTED ACCOUNTS: Provider accounts linked to identities
-- ============================================================================

-- Connected accounts (Gmail, Slack, etc.) linked to identities
CREATE TABLE IF NOT EXISTS public.connected_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'gmail', 'slack', 'notion', 'stripe', 'shopify', etc.
  account_label TEXT NOT NULL, -- "work@gmail.com", "Main Slack Workspace"
  external_account_id TEXT NOT NULL, -- Provider's account ID (email, workspace ID, etc.)
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error', 'expired')),
  scopes TEXT[] DEFAULT '[]', -- OAuth scopes granted
  last_sync_at TIMESTAMPTZ,
  error_message TEXT,
  metadata JSONB DEFAULT '{}', -- Provider-specific metadata
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(identity_id, provider, external_account_id)
);

CREATE INDEX idx_connected_accounts_identity_id ON public.connected_accounts(identity_id);
CREATE INDEX idx_connected_accounts_provider ON public.connected_accounts(provider);
CREATE INDEX idx_connected_accounts_status ON public.connected_accounts(status);

-- ============================================================================
-- ACCOUNT TOKENS: Encrypted OAuth tokens for connected accounts
-- ============================================================================

-- Encrypted OAuth tokens (access + refresh) for connected accounts
CREATE TABLE IF NOT EXISTS public.account_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connected_account_id UUID NOT NULL REFERENCES public.connected_accounts(id) ON DELETE CASCADE,
  encrypted_access_token TEXT NOT NULL, -- Encrypted access token
  encrypted_refresh_token TEXT, -- Encrypted refresh token (if available)
  expires_at TIMESTAMPTZ, -- When access token expires
  token_type TEXT DEFAULT 'Bearer',
  scope TEXT, -- Token scope
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(connected_account_id)
);

CREATE INDEX idx_account_tokens_connected_account_id ON public.account_tokens(connected_account_id);
CREATE INDEX idx_account_tokens_expires_at ON public.account_tokens(expires_at) WHERE expires_at IS NOT NULL;

-- ============================================================================
-- PERMISSIONS GRANTS: Universal permission system
-- ============================================================================

-- Universal permission grants (replaces/enhances existing permission_grants)
CREATE TABLE IF NOT EXISTS public.permissions_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'gmail', 'slack', 'browser', 'generic'
  permission TEXT NOT NULL CHECK (permission IN ('READ', 'WRITE', 'SEND', 'SUBMIT', 'PAY', 'ADMIN')),
  scope_json JSONB NOT NULL DEFAULT '{}', -- {service, account, workspace, thread, task, timeWindow, rateLimits}
  expires_at TIMESTAMPTZ, -- NULL = permanent until revoked
  rate_limit_json JSONB DEFAULT '{}', -- {maxPerHour, maxPerDay, maxPerMonth}
  granted_by TEXT NOT NULL DEFAULT 'user' CHECK (granted_by IN ('user', 'preset', 'system', 'admin')),
  preset_name TEXT, -- 'minimal', 'recommended', 'power' if granted via preset
  is_temporary BOOLEAN NOT NULL DEFAULT false, -- "Just this once" grants
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  UNIQUE(identity_id, provider, permission, scope_json) -- Prevent duplicate grants
);

CREATE INDEX idx_permissions_grants_identity_id ON public.permissions_grants(identity_id);
CREATE INDEX idx_permissions_grants_provider ON public.permissions_grants(provider);
CREATE INDEX idx_permissions_grants_permission ON public.permissions_grants(permission);
CREATE INDEX idx_permissions_grants_expires_at ON public.permissions_grants(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX idx_permissions_grants_active ON public.permissions_grants(identity_id, provider, permission) WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW());

-- ============================================================================
-- EXECUTION PROOFS: Proof bundles for all external actions
-- ============================================================================

-- Execution proofs (proof bundles) for all external actions
CREATE TABLE IF NOT EXISTS public.execution_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID, -- Reference to execution_runs if available
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- 'gmail', 'slack', 'browser', etc.
  action TEXT NOT NULL, -- 'email.send', 'calendar.create', 'browser.submit_form', etc.
  proof_json JSONB NOT NULL, -- {id, screenshot, link, receipt, metadata}
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_execution_proofs_run_id ON public.execution_proofs(run_id);
CREATE INDEX IF NOT EXISTS idx_execution_proofs_identity_id ON public.execution_proofs(identity_id);
CREATE INDEX IF NOT EXISTS idx_execution_proofs_provider ON public.execution_proofs(provider);
CREATE INDEX IF NOT EXISTS idx_execution_proofs_created_at ON public.execution_proofs(created_at);

-- ============================================================================
-- BROWSER SESSIONS: Chrome extension authenticated sessions
-- ============================================================================

-- Browser sessions for Chrome extension authenticated operator
CREATE TABLE IF NOT EXISTS public.browser_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL, -- Chrome extension device ID
  pairing_code TEXT NOT NULL UNIQUE, -- One-time pairing code
  pairing_code_expires_at TIMESTAMPTZ NOT NULL, -- Pairing code expiration
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paired', 'active', 'disconnected', 'expired')),
  last_seen_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}', -- Browser/device metadata
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(identity_id, device_id)
);

CREATE INDEX idx_browser_sessions_identity_id ON public.browser_sessions(identity_id);
CREATE INDEX idx_browser_sessions_device_id ON public.browser_sessions(device_id);
CREATE INDEX idx_browser_sessions_pairing_code ON public.browser_sessions(pairing_code);
CREATE INDEX idx_browser_sessions_status ON public.browser_sessions(status);
CREATE INDEX idx_browser_sessions_expired_codes ON public.browser_sessions(pairing_code_expires_at) WHERE status = 'pending';

-- ============================================================================
-- BROWSER TASKS: Tasks sent to Chrome extension
-- ============================================================================

-- Browser tasks queue for Chrome extension execution
CREATE TABLE IF NOT EXISTS public.browser_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_id UUID NOT NULL REFERENCES public.identities(id) ON DELETE CASCADE,
  browser_session_id UUID REFERENCES public.browser_sessions(id) ON DELETE SET NULL,
  url TEXT NOT NULL,
  steps JSONB NOT NULL, -- Array of browser action steps
  requires_approval BOOLEAN NOT NULL DEFAULT false,
  idempotency_key TEXT UNIQUE, -- Prevent duplicate task execution
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'queued', 'executing', 'awaiting_approval', 'approved', 'completed', 'failed', 'cancelled')),
  result_json JSONB, -- Execution result
  proof_json JSONB, -- Screenshots + DOM snapshots
  error_message TEXT,
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_browser_tasks_identity_id ON public.browser_tasks(identity_id);
CREATE INDEX IF NOT EXISTS idx_browser_tasks_session_id ON public.browser_tasks(browser_session_id);
CREATE INDEX IF NOT EXISTS idx_browser_tasks_status ON public.browser_tasks(status);
CREATE INDEX IF NOT EXISTS idx_browser_tasks_idempotency_key ON public.browser_tasks(idempotency_key);

-- ============================================================================
-- ROW LEVEL SECURITY POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connected_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.execution_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browser_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.browser_tasks ENABLE ROW LEVEL SECURITY;

-- Identities: Users can only access their own identities
CREATE POLICY "Users can view own identities"
  ON public.identities FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own identities"
  ON public.identities FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own identities"
  ON public.identities FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own identities"
  ON public.identities FOR DELETE
  USING (auth.uid() = user_id);

-- Connected Accounts: Users can only access accounts for their identities
CREATE POLICY "Users can view own connected accounts"
  ON public.connected_accounts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = connected_accounts.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own connected accounts"
  ON public.connected_accounts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = connected_accounts.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own connected accounts"
  ON public.connected_accounts FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = connected_accounts.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- Account Tokens: Users can only access tokens for their connected accounts
CREATE POLICY "Users can view own account tokens"
  ON public.account_tokens FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.connected_accounts
      JOIN public.identities ON identities.id = connected_accounts.identity_id
      WHERE connected_accounts.id = account_tokens.connected_account_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own account tokens"
  ON public.account_tokens FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.connected_accounts
      JOIN public.identities ON identities.id = connected_accounts.identity_id
      WHERE connected_accounts.id = account_tokens.connected_account_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own account tokens"
  ON public.account_tokens FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.connected_accounts
      JOIN public.identities ON identities.id = connected_accounts.identity_id
      WHERE connected_accounts.id = account_tokens.connected_account_id
      AND identities.user_id = auth.uid()
    )
  );

-- Permissions Grants: Users can only access grants for their identities
CREATE POLICY "Users can view own permissions grants"
  ON public.permissions_grants FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = permissions_grants.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own permissions grants"
  ON public.permissions_grants FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = permissions_grants.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own permissions grants"
  ON public.permissions_grants FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = permissions_grants.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- Execution Proofs: Users can only access proofs for their identities
CREATE POLICY "Users can view own execution proofs"
  ON public.execution_proofs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = execution_proofs.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own execution proofs"
  ON public.execution_proofs FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = execution_proofs.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- Browser Sessions: Users can only access sessions for their identities
CREATE POLICY "Users can view own browser sessions"
  ON public.browser_sessions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_sessions.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own browser sessions"
  ON public.browser_sessions FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_sessions.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own browser sessions"
  ON public.browser_sessions FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_sessions.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- Browser Tasks: Users can only access tasks for their identities
CREATE POLICY "Users can view own browser tasks"
  ON public.browser_tasks FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_tasks.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can insert own browser tasks"
  ON public.browser_tasks FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_tasks.identity_id
      AND identities.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own browser tasks"
  ON public.browser_tasks FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.identities
      WHERE identities.id = browser_tasks.identity_id
      AND identities.user_id = auth.uid()
    )
  );

-- ============================================================================
-- HELPER FUNCTIONS
-- ============================================================================

-- Function to get default identity for a user
CREATE OR REPLACE FUNCTION get_default_identity(user_uuid UUID)
RETURNS UUID AS $$
DECLARE
  default_id UUID;
BEGIN
  SELECT id INTO default_id
  FROM public.identities
  WHERE user_id = user_uuid
  AND is_default = true
  LIMIT 1;
  
  -- If no default, return first identity
  IF default_id IS NULL THEN
    SELECT id INTO default_id
    FROM public.identities
    WHERE user_id = user_uuid
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;
  
  RETURN default_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if permission is granted
CREATE OR REPLACE FUNCTION has_permission(
  identity_uuid UUID,
  provider_name TEXT,
  permission_name TEXT,
  scope_context JSONB DEFAULT '{}'::jsonb
)
RETURNS BOOLEAN AS $$
DECLARE
  grant_exists BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.permissions_grants
    WHERE identity_id = identity_uuid
    AND provider = provider_name
    AND permission = permission_name
    AND revoked_at IS NULL
    AND (expires_at IS NULL OR expires_at > NOW())
    AND (
      scope_json = scope_context
      OR scope_json @> scope_context
      OR scope_context = '{}'::jsonb
    )
  ) INTO grant_exists;
  
  RETURN grant_exists;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_identities_updated_at
  BEFORE UPDATE ON public.identities
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_connected_accounts_updated_at
  BEFORE UPDATE ON public.connected_accounts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_account_tokens_updated_at
  BEFORE UPDATE ON public.account_tokens
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_browser_sessions_updated_at
  BEFORE UPDATE ON public.browser_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_browser_tasks_updated_at
  BEFORE UPDATE ON public.browser_tasks
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE public.identities IS 'User identities for multi-account management (Work, Personal, Client A, etc.)';
COMMENT ON TABLE public.connected_accounts IS 'Provider accounts (Gmail, Slack, etc.) linked to identities';
COMMENT ON TABLE public.account_tokens IS 'Encrypted OAuth tokens for connected accounts';
COMMENT ON TABLE public.permissions_grants IS 'Universal permission grants (READ, WRITE, SEND, SUBMIT, PAY, ADMIN)';
COMMENT ON TABLE public.execution_proofs IS 'Proof bundles for all external actions';
COMMENT ON TABLE public.browser_sessions IS 'Chrome extension authenticated sessions';
COMMENT ON TABLE public.browser_tasks IS 'Tasks sent to Chrome extension for execution';



-- ============================================

-- Migration: 091_proof_stories.sql
-- PHASE 1: Proof Stories Table
-- Stores shareable proof artifacts from completed executions

CREATE TABLE IF NOT EXISTS proof_stories (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  task_id TEXT, -- Optional: links to task/goal if available
  run_id TEXT, -- Optional: links to execution run
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  outcome_type TEXT NOT NULL, -- 'subscription_cancelled', 'email_sent', 'job_applied', etc.
  headline TEXT NOT NULL,
  summary TEXT NOT NULL,
  impact_value TEXT, -- Human-readable impact (e.g., "$144/year saved")
  visibility TEXT NOT NULL DEFAULT 'private', -- 'private' | 'link'
  proof_data JSONB, -- Redacted proof anchors and verification data
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- For monitor-triggered batching
  monitor_triggered BOOLEAN NOT NULL DEFAULT false,
  batch_date DATE -- For grouping daily monitor wins
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_proof_stories_user ON proof_stories(user_id);
CREATE INDEX IF NOT EXISTS idx_proof_stories_task ON proof_stories(task_id) WHERE task_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_proof_stories_run ON proof_stories(run_id) WHERE run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_proof_stories_created ON proof_stories(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proof_stories_visibility ON proof_stories(visibility);
CREATE INDEX IF NOT EXISTS idx_proof_stories_batch ON proof_stories(batch_date, monitor_triggered) WHERE monitor_triggered = true;

-- RLS policies
ALTER TABLE proof_stories ENABLE ROW LEVEL SECURITY;

-- Users can view their own proof stories
CREATE POLICY "Users can view their own proof stories"
  ON proof_stories FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert their own proof stories
CREATE POLICY "Users can insert their own proof stories"
  ON proof_stories FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own proof stories (for visibility changes)
CREATE POLICY "Users can update their own proof stories"
  ON proof_stories FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Public can view link-visible stories (no auth required)
CREATE POLICY "Public can view link-visible proof stories"
  ON proof_stories FOR SELECT
  USING (visibility = 'link');



-- ============================================

-- Migration: 091_skill_recipes.sql
-- Skill Recipes: persist successful browser skill runs per user/domain/intent
-- RLS: user can only access their own recipes

CREATE TABLE IF NOT EXISTS public.skill_recipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  intent_hash TEXT NOT NULL,
  intent TEXT,
  skill_id TEXT NOT NULL,
  recipe_json JSONB NOT NULL,
  success_count INTEGER NOT NULL DEFAULT 1,
  last_success_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deprecated', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, domain, intent_hash)
);

CREATE INDEX IF NOT EXISTS idx_skill_recipes_user_domain_intent
  ON public.skill_recipes(user_id, domain, intent_hash);
CREATE INDEX IF NOT EXISTS idx_skill_recipes_domain ON public.skill_recipes(domain);
CREATE INDEX IF NOT EXISTS idx_skill_recipes_updated ON public.skill_recipes(updated_at DESC);

ALTER TABLE public.skill_recipes ENABLE ROW LEVEL SECURITY;

CREATE POLICY skill_recipes_select_own ON public.skill_recipes
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY skill_recipes_insert_own ON public.skill_recipes
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY skill_recipes_update_own ON public.skill_recipes
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY skill_recipes_delete_own ON public.skill_recipes
  FOR DELETE USING (auth.uid() = user_id);

COMMENT ON TABLE public.skill_recipes IS 'Persisted successful web skill recipes keyed by user, domain, and intent hash for replay';



-- ============================================

-- Migration: 092_execution_runs_paused_status.sql
-- Allow 'paused' and 'queued' on execution_runs for Needs-you + STOP ALL + resume flow
ALTER TABLE public.execution_runs
  DROP CONSTRAINT IF EXISTS execution_runs_status_check;

ALTER TABLE public.execution_runs
  ADD CONSTRAINT execution_runs_status_check
  CHECK (status IN ('queued', 'running', 'paused', 'completed', 'failed', 'canceled'));

COMMENT ON COLUMN public.execution_runs.status IS 'queued|running|paused|completed|failed|canceled - paused = needs user (CAPTCHA/2FA) or STOP ALL';



-- ============================================

-- Migration: 092_monetization_layer.sql
-- EXECUTIONOS — MONETIZATION LAYER
-- Entitlements first, checkout second

-- Subscriptions: User subscription status
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'past_due', 'cancelled', 'trialing')),
  plan_id TEXT NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  grace_period_ends_at TIMESTAMPTZ, -- For past_due grace period
  provider_subscription_id TEXT, -- Stripe subscription ID
  provider_customer_id TEXT, -- Stripe customer ID
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_subscriptions_user_id ON subscriptions(user_id);
CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_subscriptions_provider_subscription_id ON subscriptions(provider_subscription_id);

-- Entitlements: Feature permissions per user
CREATE TABLE IF NOT EXISTS entitlements (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feature TEXT NOT NULL CHECK (feature IN ('execution', 'monitors', 'responsibilities', 'priority_execution', 'history_access')),
  allowed BOOLEAN NOT NULL DEFAULT false,
  limit_value INTEGER, -- Optional limit (e.g., 100 executions/month)
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, feature)
);

CREATE INDEX idx_entitlements_user_id ON entitlements(user_id);
CREATE INDEX idx_entitlements_feature ON entitlements(feature);
CREATE INDEX idx_entitlements_allowed ON entitlements(allowed);

-- RLS Policies
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE entitlements ENABLE ROW LEVEL SECURITY;

-- Users can view their own subscriptions
CREATE POLICY "Users can view own subscriptions"
  ON subscriptions FOR SELECT
  USING (auth.uid() = user_id);

-- System can manage subscriptions (for webhooks)
CREATE POLICY "System can manage subscriptions"
  ON subscriptions FOR ALL
  USING (true);

-- Users can view their own entitlements
CREATE POLICY "Users can view own entitlements"
  ON entitlements FOR SELECT
  USING (auth.uid() = user_id);

-- System can manage entitlements
CREATE POLICY "System can manage entitlements"
  ON entitlements FOR ALL
  USING (true);

-- Default entitlements function: Set default entitlements for new users
CREATE OR REPLACE FUNCTION set_default_entitlements()
RETURNS TRIGGER AS $$
BEGIN
  -- Free tier defaults
  INSERT INTO entitlements (user_id, feature, allowed, limit_value)
  VALUES
    (NEW.id, 'execution', true, 10),
    (NEW.id, 'monitors', true, 3),
    (NEW.id, 'responsibilities', true, 5),
    (NEW.id, 'priority_execution', false, NULL),
    (NEW.id, 'history_access', true, NULL)
  ON CONFLICT (user_id, feature) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to set default entitlements on user creation
DROP TRIGGER IF EXISTS trigger_set_default_entitlements ON auth.users;
CREATE TRIGGER trigger_set_default_entitlements
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION set_default_entitlements();



-- ============================================

-- Migration: 093_intent_events.sql
-- Intent events: persist every IntentEnvelope for audit and "wrong task" debugging
CREATE TABLE IF NOT EXISTS public.intent_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_action_id text NOT NULL,
  source text NOT NULL CHECK (source IN ('chat_input', 'chip', 'widget', 'command', 'resume_button')),
  user_text text NOT NULL DEFAULT '',
  normalized_text text,
  thread_id text,
  goal_id uuid REFERENCES public.goals(id) ON DELETE SET NULL,
  run_id uuid REFERENCES public.execution_runs(id) ON DELETE SET NULL,
  ui_context jsonb DEFAULT '{}',
  timestamp timestamptz NOT NULL DEFAULT now(),
  confidence_dial_setting numeric,
  autopilot_mode text,
  strict_mode boolean DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_intent_events_user_created ON public.intent_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_intent_events_client_action ON public.intent_events(client_action_id);
CREATE INDEX IF NOT EXISTS idx_intent_events_goal ON public.intent_events(goal_id) WHERE goal_id IS NOT NULL;

ALTER TABLE public.intent_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY intent_events_user ON public.intent_events
  FOR ALL USING (auth.uid() = user_id);

COMMENT ON TABLE public.intent_events IS 'Every user submission wrapped in IntentEnvelope; single source of truth for intent audit';



-- ============================================

-- Migration: 093_organizations.sql
-- EXECUTIONOS — TEAMS & ORGANIZATIONS
-- Shared ownership of responsibilities

-- Organizations: Company/team entities
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  billing_owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organizations_owner_user_id ON organizations(owner_user_id);
CREATE INDEX idx_organizations_billing_owner_user_id ON organizations(billing_owner_user_id);

-- Organization Members: Users belonging to organizations
CREATE TABLE IF NOT EXISTS organization_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'operator', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, user_id)
);

CREATE INDEX idx_organization_members_organization_id ON organization_members(organization_id);
CREATE INDEX idx_organization_members_user_id ON organization_members(user_id);
CREATE INDEX idx_organization_members_role ON organization_members(role);

-- Responsibility Assignments: Route needs_you to specific users
CREATE TABLE IF NOT EXISTS responsibility_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  responsibility_id UUID NOT NULL REFERENCES responsibilities(id) ON DELETE CASCADE,
  assigned_to_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(responsibility_id)
);

CREATE INDEX idx_responsibility_assignments_responsibility_id ON responsibility_assignments(responsibility_id);
CREATE INDEX idx_responsibility_assignments_assigned_to_user_id ON responsibility_assignments(assigned_to_user_id);

-- Organization Activity Log: Track all organization actions
CREATE TABLE IF NOT EXISTS organization_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL, -- 'created_responsibility', 'resolved_blocked_step', 'cancelled_run', 'payment_updated', etc.
  entity_type TEXT NOT NULL, -- 'responsibility', 'run', 'subscription', etc.
  entity_id UUID,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organization_activity_organization_id ON organization_activity(organization_id);
CREATE INDEX idx_organization_activity_user_id ON organization_activity(user_id);
CREATE INDEX idx_organization_activity_created_at ON organization_activity(created_at DESC);
CREATE INDEX idx_organization_activity_action ON organization_activity(action);

-- Organization Invites: Email-based invites with tokens
CREATE TABLE IF NOT EXISTS organization_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'operator', 'viewer')),
  token TEXT NOT NULL UNIQUE,
  invited_by_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  accepted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organization_invites_organization_id ON organization_invites(organization_id);
CREATE INDEX idx_organization_invites_email ON organization_invites(email);
CREATE INDEX idx_organization_invites_token ON organization_invites(token);
CREATE INDEX idx_organization_invites_expires_at ON organization_invites(expires_at);

-- Update responsibilities to support organization ownership
ALTER TABLE responsibilities ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
CREATE INDEX idx_responsibilities_organization_id ON responsibilities(organization_id);

-- Update subscriptions to support organization billing
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;
CREATE INDEX idx_subscriptions_organization_id ON subscriptions(organization_id);

-- RLS Policies
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE responsibility_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_invites ENABLE ROW LEVEL SECURITY;

-- Organizations: Members can view their organizations
CREATE POLICY "Members can view their organizations"
  ON organizations FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = organizations.id
      AND organization_members.user_id = auth.uid()
    )
  );

-- Organization Members: Users can view members of their organizations
CREATE POLICY "Users can view members of their organizations"
  ON organization_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = organization_members.organization_id
      AND om.user_id = auth.uid()
    )
  );

-- Organization Members: Admins and owners can manage members
CREATE POLICY "Admins can manage members"
  ON organization_members FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = organization_members.organization_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );

-- Responsibility Assignments: Visible to organization members
CREATE POLICY "Organization members can view assignments"
  ON responsibility_assignments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM responsibilities r
      LEFT JOIN organizations o ON r.organization_id = o.id
      WHERE r.id = responsibility_assignments.responsibility_id
      AND (
        r.user_id = auth.uid() OR
        EXISTS (
          SELECT 1 FROM organization_members om
          WHERE om.organization_id = o.id
          AND om.user_id = auth.uid()
        )
      )
    )
  );

-- Organization Activity: Members can view activity
CREATE POLICY "Members can view organization activity"
  ON organization_activity FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = organization_activity.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

-- Organization Invites: Inviters can view/manage invites
CREATE POLICY "Inviters can manage invites"
  ON organization_invites FOR ALL
  USING (
    invited_by_user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = organization_invites.organization_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );



-- ============================================

-- Migration: 094_enterprise_reliability.sql
-- EXECUTIONOS — ENTERPRISE RELIABILITY LAYER
-- Observability, guarantees, and auditability

-- Run Guarantees: Track reliability guarantees for each run
CREATE TABLE IF NOT EXISTS run_guarantees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id TEXT NOT NULL REFERENCES execution_runs(id) ON DELETE CASCADE,
  guarantee_type TEXT NOT NULL CHECK (guarantee_type IN ('verified', 'timed', 'retried', 'manual_required')),
  satisfied BOOLEAN NOT NULL DEFAULT false,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_run_guarantees_run_id ON run_guarantees(run_id);
CREATE INDEX idx_run_guarantees_type ON run_guarantees(guarantee_type);
CREATE INDEX idx_run_guarantees_satisfied ON run_guarantees(satisfied);

-- System Incidents: Track system-wide incidents
CREATE TABLE IF NOT EXISTS system_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL, -- 'domain_outage', 'connector_failure', 'rate_limit', etc.
  affected_domain TEXT,
  description TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  impact_level TEXT NOT NULL DEFAULT 'medium' CHECK (impact_level IN ('low', 'medium', 'high')),
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_system_incidents_type ON system_incidents(type);
CREATE INDEX idx_system_incidents_domain ON system_incidents(affected_domain);
CREATE INDEX idx_system_incidents_resolved ON system_incidents(resolved_at);
CREATE INDEX idx_system_incidents_started ON system_incidents(started_at DESC);

-- Run Immutability: Track when runs become immutable (24h after completion)
CREATE TABLE IF NOT EXISTS run_immutability (
  run_id TEXT PRIMARY KEY REFERENCES execution_runs(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL,
  immutable_after TIMESTAMPTZ NOT NULL,
  is_immutable BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_run_immutability_immutable_after ON run_immutability(immutable_after);
CREATE INDEX idx_run_immutability_is_immutable ON run_immutability(is_immutable);

-- Domain Reliability Metrics: Track reliability per domain
CREATE TABLE IF NOT EXISTS domain_reliability_metrics (
  domain TEXT NOT NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  success_count INTEGER NOT NULL DEFAULT 0,
  failure_count INTEGER NOT NULL DEFAULT 0,
  manual_assist_count INTEGER NOT NULL DEFAULT 0,
  total_runs INTEGER NOT NULL DEFAULT 0,
  last_success_at TIMESTAMPTZ,
  last_failure_at TIMESTAMPTZ,
  last_manual_assist_at TIMESTAMPTZ,
  average_duration_ms INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (domain, COALESCE(organization_id::TEXT, user_id::TEXT))
);

CREATE INDEX idx_domain_reliability_domain ON domain_reliability_metrics(domain);
CREATE INDEX idx_domain_reliability_org ON domain_reliability_metrics(organization_id);
CREATE INDEX idx_domain_reliability_user ON domain_reliability_metrics(user_id);
CREATE INDEX idx_domain_reliability_updated ON domain_reliability_metrics(updated_at DESC);

-- SLA Events: Events for monitoring systems
CREATE TABLE IF NOT EXISTS sla_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (event_type IN ('RunDelayed', 'RunRecovered', 'ManualAssistRequired', 'RunCompleted', 'RunFailed')),
  run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  domain TEXT,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sla_events_type ON sla_events(event_type);
CREATE INDEX idx_sla_events_run_id ON sla_events(run_id);
CREATE INDEX idx_sla_events_org ON sla_events(organization_id);
CREATE INDEX idx_sla_events_user ON sla_events(user_id);
CREATE INDEX idx_sla_events_created ON sla_events(created_at DESC);

-- RLS Policies
ALTER TABLE run_guarantees ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE run_immutability ENABLE ROW LEVEL SECURITY;
ALTER TABLE domain_reliability_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE sla_events ENABLE ROW LEVEL SECURITY;

-- Run Guarantees: Users can view guarantees for their runs
CREATE POLICY "Users can view their run guarantees"
  ON run_guarantees FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM execution_runs er
      JOIN goals g ON er.goal_id = g.id
      WHERE er.id = run_guarantees.run_id
      AND g.user_id = auth.uid()
    )
  );

-- System Incidents: Public read access (transparency)
CREATE POLICY "Public can view system incidents"
  ON system_incidents FOR SELECT
  USING (true);

-- Run Immutability: Users can view their run immutability
CREATE POLICY "Users can view their run immutability"
  ON run_immutability FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM execution_runs er
      JOIN goals g ON er.goal_id = g.id
      WHERE er.id = run_immutability.run_id
      AND g.user_id = auth.uid()
    )
  );

-- Domain Reliability: Users can view their domain metrics
CREATE POLICY "Users can view their domain reliability"
  ON domain_reliability_metrics FOR SELECT
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = domain_reliability_metrics.organization_id
      AND om.user_id = auth.uid()
    )
  );

-- SLA Events: Users can view their SLA events
CREATE POLICY "Users can view their SLA events"
  ON sla_events FOR SELECT
  USING (
    user_id = auth.uid() OR
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = sla_events.organization_id
      AND om.user_id = auth.uid()
    )
  );



-- ============================================

-- Migration: 094_execution_events_step_idempotency_index.sql
-- Step idempotency: fast lookup by run_id + kind for plan_step_completed / plan_step_simulated
-- Used before executing a step to avoid duplicate side effects (runId + stepId check in app)
CREATE INDEX IF NOT EXISTS idx_execution_events_run_kind_step
  ON public.execution_events (run_id, kind)
  WHERE kind IN ('plan_step_completed', 'plan_step_simulated');



-- ============================================

-- Migration: 095_execution_events_step_id_column.sql
-- Canonical step_id for idempotency: completion-only, index-supported lookup.
ALTER TABLE public.execution_events
  ADD COLUMN IF NOT EXISTS step_id TEXT;

-- Backfill from data_json (stepId or step_id)
UPDATE public.execution_events
SET step_id = COALESCE(
  data_json->>'step_id',
  data_json->>'stepId'
)
WHERE kind IN ('plan_step_started', 'plan_step_completed', 'plan_step_simulated')
  AND step_id IS NULL
  AND ((data_json ? 'step_id') OR (data_json ? 'stepId'));

-- Index for idempotency: skip only when step is COMPLETED (not simulated)
CREATE INDEX IF NOT EXISTS idx_execution_events_run_step_completed
  ON public.execution_events (run_id, step_id)
  WHERE kind = 'plan_step_completed';



-- ============================================

-- Migration: 095_integration_layer.sql
-- EXECUTIONOS — ECOSYSTEM & INTEGRATION LAYER
-- Safe outcome-oriented API for external systems

-- API Keys: Authentication for external systems
CREATE TABLE IF NOT EXISTS api_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  hashed_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 60,
  rate_limit_per_hour INTEGER NOT NULL DEFAULT 1000
);

CREATE INDEX idx_api_keys_organization_id ON api_keys(organization_id);
CREATE INDEX idx_api_keys_hashed_key ON api_keys(hashed_key);
CREATE INDEX idx_api_keys_revoked ON api_keys(revoked_at) WHERE revoked_at IS NULL;

-- Webhook Endpoints: Outbound webhooks for external systems
CREATE TABLE IF NOT EXISTS webhook_endpoints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  secret TEXT NOT NULL,
  event_types TEXT[] NOT NULL DEFAULT '{}',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_webhook_endpoints_organization_id ON webhook_endpoints(organization_id);
CREATE INDEX idx_webhook_endpoints_active ON webhook_endpoints(active);

-- Webhook Deliveries: Track webhook delivery attempts
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_endpoint_id UUID NOT NULL REFERENCES webhook_endpoints(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_webhook_deliveries_endpoint_id ON webhook_deliveries(webhook_endpoint_id);
CREATE INDEX idx_webhook_deliveries_status ON webhook_deliveries(status);
CREATE INDEX idx_webhook_deliveries_next_retry ON webhook_deliveries(next_retry_at) WHERE status = 'pending';

-- External References: Map external system IDs to responsibilities
CREATE TABLE IF NOT EXISTS external_references (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  external_id TEXT NOT NULL,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE SET NULL,
  goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, external_id)
);

CREATE INDEX idx_external_references_organization_id ON external_references(organization_id);
CREATE INDEX idx_external_references_external_system ON external_references(external_system);
CREATE INDEX idx_external_references_external_id ON external_references(external_id);
CREATE INDEX idx_external_references_responsibility_id ON external_references(responsibility_id);
CREATE INDEX idx_external_references_goal_id ON external_references(goal_id);
CREATE INDEX idx_external_references_run_id ON external_references(run_id);

-- API Usage Logs: Track API usage for audit and rate limiting
CREATE TABLE IF NOT EXISTS api_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  api_key_id UUID NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  method TEXT NOT NULL,
  status_code INTEGER,
  response_time_ms INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_api_usage_logs_api_key_id ON api_usage_logs(api_key_id);
CREATE INDEX idx_api_usage_logs_created_at ON api_usage_logs(created_at DESC);

-- RLS Policies
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_endpoints ENABLE ROW LEVEL SECURITY;
ALTER TABLE webhook_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_references ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_usage_logs ENABLE ROW LEVEL SECURITY;

-- API Keys: Organization admins can manage
CREATE POLICY "Admins can manage API keys"
  ON api_keys FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = api_keys.organization_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );

-- Webhook Endpoints: Organization admins can manage
CREATE POLICY "Admins can manage webhook endpoints"
  ON webhook_endpoints FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = webhook_endpoints.organization_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );

-- Webhook Deliveries: Organization admins can view
CREATE POLICY "Admins can view webhook deliveries"
  ON webhook_deliveries FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM webhook_endpoints we
      JOIN organization_members om ON om.organization_id = we.organization_id
      WHERE we.id = webhook_deliveries.webhook_endpoint_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );

-- External References: Organization members can view
CREATE POLICY "Members can view external references"
  ON external_references FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members om
      WHERE om.organization_id = external_references.organization_id
      AND om.user_id = auth.uid()
    )
  );

-- API Usage Logs: Organization admins can view
CREATE POLICY "Admins can view API usage logs"
  ON api_usage_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM api_keys ak
      JOIN organization_members om ON om.organization_id = ak.organization_id
      WHERE ak.id = api_usage_logs.api_key_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );



-- ============================================

-- Migration: 096_risk_signals.sql
/**
 * PERCEIVED RISK ENGINE - Risk Signals
 * 
 * PHASE 1: Passive scan generates risk signals before guards exist
 */

CREATE TABLE IF NOT EXISTS risk_signals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('recurring_charge', 'trial_ending', 'duplicate_charge', 'price_increase', 'unused_subscription')),
  confidence DECIMAL(3, 2) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  description TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_signals_user_id ON risk_signals(user_id);
CREATE INDEX IF NOT EXISTS idx_risk_signals_type ON risk_signals(type);
CREATE INDEX IF NOT EXISTS idx_risk_signals_detected_at ON risk_signals(detected_at);
CREATE INDEX IF NOT EXISTS idx_risk_signals_resolved_at ON risk_signals(resolved_at) WHERE resolved_at IS NULL;

-- RLS Policies
ALTER TABLE risk_signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own risk signals"
  ON risk_signals FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert risk signals"
  ON risk_signals FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own risk signals"
  ON risk_signals FOR UPDATE
  USING (auth.uid() = user_id);

/**
 * PHASE 6: Continuous watch feedback
 */
CREATE TABLE IF NOT EXISTS watch_check_ins (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  issues_found INTEGER NOT NULL DEFAULT 0,
  accounts_checked INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_watch_check_ins_user_id ON watch_check_ins(user_id);
CREATE INDEX IF NOT EXISTS idx_watch_check_ins_checked_at ON watch_check_ins(checked_at DESC);

-- RLS Policies
ALTER TABLE watch_check_ins ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own watch check-ins"
  ON watch_check_ins FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert watch check-ins"
  ON watch_check_ins FOR INSERT
  WITH CHECK (true);



-- ============================================

-- Migration: 096_run_leader_lease.sql
 


-- ============================================

-- Migration: 097_activation_analytics.sql
/**
 * ACTIVATION ANALYTICS
 * 
 * Track user decisions, not page visits
 * Understand where users hesitate before activation
 */

-- PHASE 1: Core Funnel Events
CREATE TABLE IF NOT EXISTS user_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  event TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_events_user_id ON user_events(user_id);
CREATE INDEX IF NOT EXISTS idx_user_events_session_id ON user_events(session_id);
CREATE INDEX IF NOT EXISTS idx_user_events_event ON user_events(event);
CREATE INDEX IF NOT EXISTS idx_user_events_created_at ON user_events(created_at);

-- RLS Policies
ALTER TABLE user_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own events"
  ON user_events FOR SELECT
  USING (auth.uid() = user_id OR user_id IS NULL);

CREATE POLICY "System can insert events"
  ON user_events FOR INSERT
  WITH CHECK (true);

-- PHASE 3: Time to Value
CREATE TABLE IF NOT EXISTS activation_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  seconds_to_value INTEGER,
  account_connected_at TIMESTAMPTZ,
  first_action_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX IF NOT EXISTS idx_activation_metrics_user_id ON activation_metrics(user_id);
CREATE INDEX IF NOT EXISTS idx_activation_metrics_seconds_to_value ON activation_metrics(seconds_to_value);

-- RLS Policies
ALTER TABLE activation_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own metrics"
  ON activation_metrics FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert/update metrics"
  ON activation_metrics FOR ALL
  WITH CHECK (true);

-- PHASE 4: Drop-off Snapshots
CREATE TABLE IF NOT EXISTS activation_stats (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  step TEXT NOT NULL,
  users_entered INTEGER NOT NULL DEFAULT 0,
  users_completed INTEGER NOT NULL DEFAULT 0,
  conversion_rate DECIMAL(5, 2),
  snapshot_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activation_stats_step ON activation_stats(step);
CREATE INDEX IF NOT EXISTS idx_activation_stats_snapshot_at ON activation_stats(snapshot_at DESC);

-- RLS Policies
ALTER TABLE activation_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view stats"
  ON activation_stats FOR SELECT
  USING (true);

CREATE POLICY "System can insert stats"
  ON activation_stats FOR INSERT
  WITH CHECK (true);

-- PHASE 6: Experiment Support
-- Add experiment_variant to users table (if not exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'users' AND column_name = 'experiment_variant'
  ) THEN
    ALTER TABLE auth.users ADD COLUMN experiment_variant TEXT;
  END IF;
END $$;

-- PHASE 5: Session Replay Markers (stored in user_events with special event types)
-- No separate table needed - uses user_events with event types:
-- connect_started, connect_failed, risk_displayed, needs_you_triggered



-- ============================================

-- Migration: 097_execution_mode_preference.sql
-- Execution mode preference: Assist me vs Execute for me (default). Persisted per user.
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_preferences') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'user_preferences' AND column_name = 'execution_mode'
    ) THEN
      ALTER TABLE public.user_preferences
      ADD COLUMN execution_mode TEXT DEFAULT 'execute' CHECK (execution_mode IN ('assist', 'execute'));
    END IF;
  END IF;
END $$;

COMMENT ON COLUMN public.user_preferences.execution_mode IS 'User preference: assist (plans + asks before actions) or execute (runs actions when allowed). Default: execute';



-- ============================================

-- Migration: 098_autonomous_optimization.sql
/**
 * AUTONOMOUS PRODUCT OPTIMIZATION LAYER
 * 
 * ExecutionOS automatically improves activation and retention
 * using observed behavior patterns
 */

-- PHASE 1: Learning Models
CREATE TABLE IF NOT EXISTS behavior_insights (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  insight_type TEXT NOT NULL CHECK (insight_type IN ('dropoff', 'hesitation', 'slow_value', 'confusion')),
  location TEXT NOT NULL CHECK (location IN ('connect', 'risk', 'guard_activation', 'payment')),
  confidence DECIMAL(3, 2) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  affected_percent DECIMAL(5, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_behavior_insights_type ON behavior_insights(insight_type);
CREATE INDEX IF NOT EXISTS idx_behavior_insights_location ON behavior_insights(location);
CREATE INDEX IF NOT EXISTS idx_behavior_insights_created_at ON behavior_insights(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_behavior_insights_resolved_at ON behavior_insights(resolved_at) WHERE resolved_at IS NULL;

-- RLS Policies
ALTER TABLE behavior_insights ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view insights"
  ON behavior_insights FOR SELECT
  USING (true);

CREATE POLICY "System can insert insights"
  ON behavior_insights FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update insights"
  ON behavior_insights FOR UPDATE
  USING (true);

-- PHASE 2: Adaptive Copy Variants
CREATE TABLE IF NOT EXISTS copy_variants (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  element_key TEXT NOT NULL,
  variant TEXT NOT NULL,
  performance_score DECIMAL(5, 2) DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT false,
  users_exposed INTEGER NOT NULL DEFAULT 0,
  conversions INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  archived_at TIMESTAMPTZ,
  UNIQUE(element_key, variant)
);

CREATE INDEX IF NOT EXISTS idx_copy_variants_element_key ON copy_variants(element_key);
CREATE INDEX IF NOT EXISTS idx_copy_variants_active ON copy_variants(active);
CREATE INDEX IF NOT EXISTS idx_copy_variants_performance_score ON copy_variants(performance_score DESC);

-- RLS Policies
ALTER TABLE copy_variants ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view variants"
  ON copy_variants FOR SELECT
  USING (true);

CREATE POLICY "System can manage variants"
  ON copy_variants FOR ALL
  WITH CHECK (true);

-- PHASE 4: Optimization Log
CREATE TABLE IF NOT EXISTS optimization_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  change_type TEXT NOT NULL CHECK (change_type IN ('copy_variant', 'flow_reorder', 'experiment_promoted')),
  element_key TEXT,
  old_value TEXT,
  new_value TEXT,
  improvement_percent DECIMAL(5, 2),
  users_affected INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_optimization_logs_change_type ON optimization_logs(change_type);
CREATE INDEX IF NOT EXISTS idx_optimization_logs_created_at ON optimization_logs(created_at DESC);

-- RLS Policies
ALTER TABLE optimization_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view logs"
  ON optimization_logs FOR SELECT
  USING (true);

CREATE POLICY "System can insert logs"
  ON optimization_logs FOR INSERT
  WITH CHECK (true);

-- PHASE 7: System Control
CREATE TABLE IF NOT EXISTS optimizer_control (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_frozen BOOLEAN NOT NULL DEFAULT false,
  frozen_reason TEXT,
  frozen_at TIMESTAMPTZ,
  frozen_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(id)
);

-- Initialize control record
INSERT INTO optimizer_control (id, system_frozen) VALUES ('main', false)
ON CONFLICT (id) DO NOTHING;

-- RLS Policies
ALTER TABLE optimizer_control ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view control"
  ON optimizer_control FOR SELECT
  USING (true);

CREATE POLICY "Internal can update control"
  ON optimizer_control FOR UPDATE
  USING (true);



-- ============================================

-- Migration: 098_user_preferences_upsert_safety.sql
-- Ensure user_preferences can be safely upserted by user_id (unique constraint).
-- execution_runs.status already allows paused/queued (092).
-- If user_preferences has id as PK (052 path), ensure unique on user_id for upsert.

DO $$
BEGIN
  -- Ensure unique on user_id for user_preferences when table has id as PK
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_preferences') THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_preferences' AND column_name = 'id') THEN
      -- Table has id column (052 alternative path); ensure unique on user_id for upsert
      IF NOT EXISTS (
        SELECT 1 FROM pg_indexes WHERE tablename = 'user_preferences' AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%user_id%'
      ) THEN
        CREATE UNIQUE INDEX IF NOT EXISTS idx_user_preferences_user_id_unique ON public.user_preferences(user_id);
      END IF;
    END IF;
  END IF;
END $$;

-- Index ensures upsert by user_id in API (execution-mode, model preference)



-- ============================================

-- Migration: 099_check_applied_migrations.sql
-- Production env verification: report whether required migrations are applied.
-- Called by scripts/verify-prod-env via lib/supabase/check-migrations-applied.ts

CREATE OR REPLACE FUNCTION public.check_applied_migrations()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  execution_runs_ok boolean;
  user_prefs_ok boolean;
  lease_func_ok boolean;
BEGIN
  -- 092: execution_runs has status column (paused/queued added in 092)
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'execution_runs' AND column_name = 'status'
  ) INTO execution_runs_ok;

  -- 098: user_preferences has unique on user_id
  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'user_preferences'
      AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%user_id%'
  ) INTO user_prefs_ok;

  -- 096: try_acquire_run_leader_lease exists
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND p.proname = 'try_acquire_run_leader_lease'
  ) INTO lease_func_ok;

  RETURN jsonb_build_object(
    'execution_runs_has_status', execution_runs_ok,
    'user_preferences_unique_user_id', user_prefs_ok,
    'try_acquire_run_leader_lease_exists', lease_func_ok
  );
END;
$$;

COMMENT ON FUNCTION public.check_applied_migrations IS 'Used by verify-prod-env to confirm required migrations are applied (092, 096, 098).';



-- ============================================

-- Migration: 099_self_distribution.sql
/**
 * SELF DISTRIBUTION ENGINE
 * 
 * ExecutionOS spreads as a consequence of doing work
 * Every successful protection event creates shareable incident pages
 */

-- PHASE 1: Shareable Incident Pages
CREATE TABLE IF NOT EXISTS incident_pages (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id TEXT REFERENCES execution_runs(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  outcome_type TEXT NOT NULL,
  generalized_description TEXT NOT NULL,
  proof_type TEXT NOT NULL,
  prevented_category TEXT NOT NULL CHECK (prevented_category IN ('billing_issue', 'subscription_renewal', 'refund_problem', 'duplicate_charge', 'price_increase', 'unused_subscription')),
  public_token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  view_count INTEGER NOT NULL DEFAULT 0,
  share_count INTEGER NOT NULL DEFAULT 0,
  acquired_users INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_incident_pages_public_token ON incident_pages(public_token);
CREATE INDEX IF NOT EXISTS idx_incident_pages_prevented_category ON incident_pages(prevented_category);
CREATE INDEX IF NOT EXISTS idx_incident_pages_created_at ON incident_pages(created_at DESC);

-- RLS Policies
ALTER TABLE incident_pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can view incident pages"
  ON incident_pages FOR SELECT
  USING (true);

CREATE POLICY "Users can view their own incident pages"
  ON incident_pages FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert incident pages"
  ON incident_pages FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update incident pages"
  ON incident_pages FOR UPDATE
  USING (true);

-- PHASE 7: Silent Growth Metrics
CREATE TABLE IF NOT EXISTS acquisition_tracking (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  acquisition_source TEXT NOT NULL CHECK (acquisition_source IN ('outcome', 'share', 'problem_search', 'direct', 'other')),
  incident_page_id TEXT REFERENCES incident_pages(id),
  referrer_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB
);

CREATE INDEX IF NOT EXISTS idx_acquisition_tracking_user_id ON acquisition_tracking(user_id);
CREATE INDEX IF NOT EXISTS idx_acquisition_tracking_source ON acquisition_tracking(acquisition_source);
CREATE INDEX IF NOT EXISTS idx_acquisition_tracking_created_at ON acquisition_tracking(created_at DESC);

-- RLS Policies
ALTER TABLE acquisition_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Internal can view acquisition tracking"
  ON acquisition_tracking FOR SELECT
  USING (true);

CREATE POLICY "System can insert acquisition tracking"
  ON acquisition_tracking FOR INSERT
  WITH CHECK (true);



-- ============================================

-- Migration: 100_browser_introspection_requests.sql
-- Durable browser introspection requests (survives restarts).
-- Used when paired but introspection missing: create request, poll until fulfilled or expired.

CREATE TABLE IF NOT EXISTS public.browser_introspection_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  url TEXT,
  run_id UUID,
  task_id UUID,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'fulfilled', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes'),
  fulfilled_at TIMESTAMPTZ
);

CREATE INDEX idx_browser_introspection_requests_user_status_created
  ON public.browser_introspection_requests(user_id, status, created_at DESC);

ALTER TABLE public.browser_introspection_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own introspection requests" ON public.browser_introspection_requests
  FOR ALL USING (auth.uid() = user_id);



-- ============================================

-- Migration: 100_compounding_intelligence.sql
/**
 * COMPOUNDING INTELLIGENCE MOAT
 * 
 * Every run permanently improves the system's ability to handle the world
 * ExecutionOS gets better at the internet itself — not just tasks
 */

-- PHASE 1: Interaction Memory
CREATE TABLE IF NOT EXISTS site_interaction_patterns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain TEXT NOT NULL,
  goal_type TEXT NOT NULL,
  successful_actions JSONB NOT NULL DEFAULT '[]',
  failed_actions JSONB NOT NULL DEFAULT '[]',
  selector_hints JSONB NOT NULL DEFAULT '[]',
  navigation_paths JSONB NOT NULL DEFAULT '[]',
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confidence_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence_score >= 0 AND confidence_score <= 1),
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(domain, goal_type)
);

CREATE INDEX IF NOT EXISTS idx_site_patterns_domain ON site_interaction_patterns(domain);
CREATE INDEX IF NOT EXISTS idx_site_patterns_goal_type ON site_interaction_patterns(goal_type);
CREATE INDEX IF NOT EXISTS idx_site_patterns_confidence ON site_interaction_patterns(confidence_score DESC);
CREATE INDEX IF NOT EXISTS idx_site_patterns_last_verified ON site_interaction_patterns(last_verified_at DESC);

-- RLS Policies
ALTER TABLE site_interaction_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage patterns"
  ON site_interaction_patterns FOR ALL
  USING (true);

-- PHASE 2: Layout Change Detection
CREATE TABLE IF NOT EXISTS site_layout_versions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain TEXT NOT NULL,
  layout_hash TEXT NOT NULL,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  change_type TEXT NOT NULL CHECK (change_type IN ('minor', 'major')),
  breakage_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
  is_unstable BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(domain, layout_hash)
);

CREATE INDEX IF NOT EXISTS idx_layout_versions_domain ON site_layout_versions(domain);
CREATE INDEX IF NOT EXISTS idx_layout_versions_unstable ON site_layout_versions(is_unstable);
CREATE INDEX IF NOT EXISTS idx_layout_versions_last_seen ON site_layout_versions(last_seen DESC);

-- RLS Policies
ALTER TABLE site_layout_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage layout versions"
  ON site_layout_versions FOR ALL
  USING (true);

-- PHASE 3: Execution Strategies
CREATE TABLE IF NOT EXISTS execution_strategies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain TEXT,
  goal_type TEXT NOT NULL,
  strategy_type TEXT NOT NULL CHECK (strategy_type IN ('deterministic_selectors', 'semantic_navigation', 'search_fallback', 'support_contact_fallback', 'human_assist')),
  success_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
  usage_count INTEGER NOT NULL DEFAULT 0,
  last_success_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_strategies_domain ON execution_strategies(domain);
CREATE INDEX IF NOT EXISTS idx_strategies_goal_type ON execution_strategies(goal_type);
CREATE INDEX IF NOT EXISTS idx_strategies_success_rate ON execution_strategies(success_rate DESC);

-- RLS Policies
ALTER TABLE execution_strategies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage strategies"
  ON execution_strategies FOR ALL
  USING (true);

-- PHASE 4: Cross-Domain Pattern Library
CREATE TABLE IF NOT EXISTS pattern_library (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  pattern_type TEXT NOT NULL CHECK (pattern_type IN ('billing_page', 'cancel_flow', 'invoice_download', 'support_request', 'subscription_management')),
  keywords JSONB NOT NULL DEFAULT '[]',
  selectors JSONB NOT NULL DEFAULT '[]',
  navigation_hints JSONB NOT NULL DEFAULT '[]',
  success_count INTEGER NOT NULL DEFAULT 0,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  confidence_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5,
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pattern_library_type ON pattern_library(pattern_type);
CREATE INDEX IF NOT EXISTS idx_pattern_library_confidence ON pattern_library(confidence_score DESC);

-- RLS Policies
ALTER TABLE pattern_library ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage pattern library"
  ON pattern_library FOR ALL
  USING (true);

-- PHASE 7: Universal Skills
CREATE TABLE IF NOT EXISTS universal_skills (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  skill_name TEXT NOT NULL UNIQUE,
  skill_type TEXT NOT NULL CHECK (skill_type IN ('cancel_subscription', 'download_invoice', 'submit_support_request', 'update_payment_method', 'view_billing_history')),
  pattern_ids TEXT[] NOT NULL DEFAULT '{}',
  success_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
  domain_count INTEGER NOT NULL DEFAULT 0,
  usage_count INTEGER NOT NULL DEFAULT 0,
  promoted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_universal_skills_type ON universal_skills(skill_type);
CREATE INDEX IF NOT EXISTS idx_universal_skills_success_rate ON universal_skills(success_rate DESC);

-- RLS Policies
ALTER TABLE universal_skills ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage universal skills"
  ON universal_skills FOR ALL
  USING (true);



-- ============================================

-- Migration: 100_handled_responsibility_summaries.sql
-- Lightweight persistence for responsibility confirmation continuity.
-- Used only to improve future confirmation phrasing (e.g. "You asked me to follow up — I've sent another message.").

CREATE TABLE IF NOT EXISTS public.handled_responsibility_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES public.goals(id) ON DELETE SET NULL,
  run_id TEXT,
  summary_short TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_handled_summaries_user_created
  ON public.handled_responsibility_summaries(user_id, created_at DESC);

ALTER TABLE public.handled_responsibility_summaries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own handled summaries"
  ON public.handled_responsibility_summaries
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);



-- ============================================

-- Migration: 101_run_waits.sql
-- Run waits: track runs paused waiting on a connector so OAuth callback can resume.
-- Used to make "connectors not resuming run" impossible.

CREATE TABLE IF NOT EXISTS run_waits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES execution_runs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  wait_reason TEXT NOT NULL DEFAULT 'AUTHENTICATION',
  connector_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_run_waits_user_connector_created
  ON run_waits (user_id, connector_id, created_at DESC);

COMMENT ON TABLE run_waits IS 'Runs paused waiting on connector OAuth; used by auth callbacks to resume.';



-- ============================================

-- Migration: 102_check_run_waits.sql
-- Extend check_applied_migrations to include run_waits (101) so verify-prod-env fails if migration not applied.

CREATE OR REPLACE FUNCTION public.check_applied_migrations()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  execution_runs_ok boolean;
  user_prefs_ok boolean;
  lease_func_ok boolean;
  run_waits_ok boolean;
BEGIN
  -- 092: execution_runs has status column
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'execution_runs' AND column_name = 'status'
  ) INTO execution_runs_ok;

  -- 098: user_preferences has unique on user_id
  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'user_preferences'
      AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%user_id%'
  ) INTO user_prefs_ok;

  -- 096: try_acquire_run_leader_lease exists
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND p.proname = 'try_acquire_run_leader_lease'
  ) INTO lease_func_ok;

  -- 101: run_waits table exists with run_id, user_id, connector_id and an index
  SELECT (
    SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'run_waits')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'run_waits' AND column_name = 'run_id')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'run_waits' AND column_name = 'user_id')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'run_waits' AND column_name = 'connector_id')
    AND EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'run_waits')
  ) INTO run_waits_ok;

  RETURN jsonb_build_object(
    'execution_runs_has_status', execution_runs_ok,
    'user_preferences_unique_user_id', user_prefs_ok,
    'try_acquire_run_leader_lease_exists', lease_func_ok,
    'run_waits_exists', run_waits_ok
  );
END;
$$;

COMMENT ON FUNCTION public.check_applied_migrations IS 'Used by verify-prod-env to confirm required migrations are applied (092, 096, 098, 101).';



-- ============================================

-- Migration: 103_operational_profile.sql
-- Add operational_profile to user_preferences for /setup/profile (Operational Profile).
-- Stores: role_context, decision_policy, operational_priorities, communication_style.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'user_preferences' AND column_name = 'operational_profile'
  ) THEN
    ALTER TABLE public.user_preferences
    ADD COLUMN operational_profile JSONB DEFAULT '{}';
  END IF;
END $$;

COMMENT ON COLUMN public.user_preferences.operational_profile IS 'Operational Profile: role_context, decision_policy, operational_priorities, communication_style. Used by /setup/profile.';



-- ============================================

-- Migration: 104_delegation_intake.sql
-- Delegation Link: public intake for non-users to submit responsibilities.
-- User gets a link; non-users submit; system creates intake for user.

CREATE TABLE IF NOT EXISTS public.delegation_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_delegation_links_slug ON public.delegation_links(slug);

CREATE TABLE IF NOT EXISTS public.delegation_intakes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id UUID NOT NULL REFERENCES public.delegation_links(id) ON DELETE CASCADE,
  responsibility_text TEXT NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined'))
);

CREATE INDEX IF NOT EXISTS idx_delegation_intakes_link ON public.delegation_intakes(link_id);

ALTER TABLE public.delegation_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delegation_intakes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read delegation links by slug" ON public.delegation_links
  FOR SELECT USING (true);

CREATE POLICY "Users can manage own delegation links" ON public.delegation_links
  FOR ALL USING (auth.uid() = user_id);

CREATE POLICY "Anyone can insert delegation intakes" ON public.delegation_intakes
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Link owners can read intakes" ON public.delegation_intakes
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.delegation_links dl WHERE dl.id = link_id AND dl.user_id = auth.uid())
  );



-- ============================================

-- Migration: 105_operational_profiles.sql
-- Operational Profiles v2
-- Durable profile table used by engine + UI. Real personalization, not just settings.

CREATE TABLE IF NOT EXISTS public.operational_profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  timezone TEXT DEFAULT 'UTC',
  working_hours JSONB DEFAULT '{"days":[1,2,3,4,5],"start":"09:00","end":"17:00"}',
  communication_style TEXT DEFAULT 'direct' CHECK (communication_style IN ('direct','warm','concise','detailed')),
  risk_tolerance TEXT DEFAULT 'medium' CHECK (risk_tolerance IN ('low','medium','high')),
  approval_policy JSONB DEFAULT '{"payments":true,"browser":"mode","connectors":"jit"}',
  default_proof_level TEXT DEFAULT 'standard' CHECK (default_proof_level IN ('standard','strict')),
  priorities_ranked JSONB DEFAULT '["Money","Time","Health","Relationships","Compliance"]',
  top_context JSONB DEFAULT '{}',
  pos_brief TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- top_context: { role: string, primary_goals: string[], common_tools: string[] }
-- approval_policy: { payments: bool, browser: string, connectors: string }

CREATE INDEX IF NOT EXISTS idx_operational_profiles_user ON public.operational_profiles(user_id);

ALTER TABLE public.operational_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own operational profile" ON public.operational_profiles
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own operational profile" ON public.operational_profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own operational profile" ON public.operational_profiles
  FOR UPDATE USING (auth.uid() = user_id);



-- ============================================

-- Migration: 106_public_artifacts.sql
-- Public Artifacts
-- Shareable outcome artifacts (Receipt / Brief / Before-After). Redacted payloads only.

CREATE TABLE IF NOT EXISTS public.public_artifacts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('receipt','brief','before_after')),
  payload_json JSONB NOT NULL DEFAULT '{}',
  public_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_public_artifacts_user ON public.public_artifacts(user_id);
CREATE INDEX IF NOT EXISTS idx_public_artifacts_id ON public.public_artifacts(id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_public_artifacts_public_url ON public.public_artifacts(public_url) WHERE public_url IS NOT NULL;

ALTER TABLE public.public_artifacts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owners can create artifacts" ON public.public_artifacts
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owners and public can read artifacts" ON public.public_artifacts
  FOR SELECT USING (auth.uid() = user_id OR public_url IS NOT NULL);



-- ============================================

-- Migration: 107_delegation_v2.sql
-- Delegation Link v2
-- Extend delegation_intakes with requester fields. Add enabled to delegation_links.
-- delegated_requests flow: submit -> pending -> owner approves -> run executes.

ALTER TABLE public.delegation_links
  ADD COLUMN IF NOT EXISTS enabled BOOLEAN DEFAULT true;

ALTER TABLE public.delegation_intakes
  ADD COLUMN IF NOT EXISTS requester_name TEXT,
  ADD COLUMN IF NOT EXISTS requester_email TEXT,
  ADD COLUMN IF NOT EXISTS context TEXT;



-- ============================================

-- Migration: 108_rate_limits.sql
-- Rate limits table for public-facing endpoints.
-- Keyed by (scope, ip_hash, user_id). Rolling window with TTL.

CREATE TABLE IF NOT EXISTS public.rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  user_id TEXT,
  count INTEGER NOT NULL DEFAULT 1,
  window_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_scope_ip ON public.rate_limits(scope, ip_hash);
CREATE INDEX IF NOT EXISTS idx_rate_limits_scope_user ON public.rate_limits(scope, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON public.rate_limits(window_start);

-- RLS: No policies = deny anon. Service role (createServiceClient) bypasses RLS.
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;



-- ============================================

-- Migration: 109_delegation_status_machine.sql
-- Delegation status machine: approved_at, declined_at, goal_id, run_id.
-- Status: pending | approved | declined (terminal).

ALTER TABLE public.delegation_intakes
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS declined_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS goal_id UUID,
  ADD COLUMN IF NOT EXISTS run_id UUID;

-- Rename 'accepted' -> 'approved' for clarity (if old data exists)
UPDATE public.delegation_intakes SET status = 'approved' WHERE status = 'accepted';

-- Enforce status check (pending | approved | declined)
ALTER TABLE public.delegation_intakes DROP CONSTRAINT IF EXISTS delegation_intakes_status_check;
ALTER TABLE public.delegation_intakes ADD CONSTRAINT delegation_intakes_status_check
  CHECK (status IN ('pending', 'approved', 'declined'));



-- ============================================

-- Migration: 110_check_launch_migrations.sql
-- Extend check_applied_migrations for launch blockers (106, 108, 109, 105).
-- verify-prod-env fails if any are missing.

CREATE OR REPLACE FUNCTION public.check_applied_migrations()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  execution_runs_ok boolean;
  user_prefs_ok boolean;
  lease_func_ok boolean;
  run_waits_ok boolean;
  public_artifacts_ok boolean;
  rate_limits_ok boolean;
  delegation_status_ok boolean;
  operational_profiles_ok boolean;
BEGIN
  -- 092
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'execution_runs' AND column_name = 'status'
  ) INTO execution_runs_ok;

  -- 098
  SELECT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'user_preferences'
      AND indexdef LIKE '%UNIQUE%' AND indexdef LIKE '%user_id%'
  ) INTO user_prefs_ok;

  -- 096
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public' AND p.proname = 'try_acquire_run_leader_lease'
  ) INTO lease_func_ok;

  -- 101
  SELECT (
    SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'run_waits')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'run_waits' AND column_name = 'run_id')
    AND EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'run_waits')
  ) INTO run_waits_ok;

  -- 106: public_artifacts
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'public_artifacts'
  ) INTO public_artifacts_ok;

  -- 108: rate_limits
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'rate_limits'
  ) INTO rate_limits_ok;

  -- 109: delegation_status_machine (approved_at, declined_at, goal_id, run_id, status constraint)
  SELECT (
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'delegation_intakes' AND column_name = 'approved_at')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'delegation_intakes' AND column_name = 'declined_at')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'delegation_intakes' AND column_name = 'goal_id')
    AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'delegation_intakes' AND column_name = 'run_id')
    AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'delegation_intakes_status_check')
  ) INTO delegation_status_ok;

  -- 105: operational_profiles
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'operational_profiles'
  ) INTO operational_profiles_ok;

  RETURN jsonb_build_object(
    'execution_runs_has_status', execution_runs_ok,
    'user_preferences_unique_user_id', user_prefs_ok,
    'try_acquire_run_leader_lease_exists', lease_func_ok,
    'run_waits_exists', run_waits_ok,
    'public_artifacts_exists', public_artifacts_ok,
    'rate_limits_exists', rate_limits_ok,
    'delegation_status_machine_exists', delegation_status_ok,
    'operational_profiles_exists', operational_profiles_ok
  );
END;
$$;

COMMENT ON FUNCTION public.check_applied_migrations IS 'Used by verify-prod-env to confirm launch migrations (092, 096, 098, 101, 105, 106, 108, 109).';



-- ============================================

-- Migration: 111_coverage_expansion.sql
/**
 * AUTONOMOUS COVERAGE EXPANSION
 * 
 * PHASE 1: Coverage Map Model
 * Tracks what surfaces are covered and what should be added next
 */

-- CoverageSurface: Tracks connected surfaces (billing portals, email inboxes, etc.)
CREATE TABLE IF NOT EXISTS coverage_surfaces (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  surface_type TEXT NOT NULL CHECK (surface_type IN (
    'billing_portal',
    'email_inbox',
    'receipts',
    'bank_portal',
    'app_store',
    'subscriptions_hub',
    'invoices_portal'
  )),
  status TEXT NOT NULL DEFAULT 'unknown' CHECK (status IN ('unknown', 'connected', 'needs_you', 'degraded')),
  last_checked_at TIMESTAMPTZ,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain, surface_type)
);

CREATE INDEX IF NOT EXISTS idx_coverage_surfaces_user_id ON coverage_surfaces(user_id);
CREATE INDEX IF NOT EXISTS idx_coverage_surfaces_domain ON coverage_surfaces(domain);
CREATE INDEX IF NOT EXISTS idx_coverage_surfaces_status ON coverage_surfaces(status);
CREATE INDEX IF NOT EXISTS idx_coverage_surfaces_surface_type ON coverage_surfaces(surface_type);

-- CoverageSuggestion: Proposes new surfaces to connect
CREATE TABLE IF NOT EXISTS coverage_suggestions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  suggested_surface_type TEXT NOT NULL CHECK (suggested_surface_type IN (
    'billing_portal',
    'email_inbox',
    'receipts',
    'bank_portal',
    'app_store',
    'subscriptions_hub',
    'invoices_portal'
  )),
  reason TEXT NOT NULL, -- Generalized reason (no merchant names)
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  source TEXT NOT NULL CHECK (source IN ('browser_discovery', 'email_discovery', 'device_session', 'manual')),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ, -- When user connects or dismisses
  dismissed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_user_id ON coverage_suggestions(user_id);
CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_domain ON coverage_suggestions(domain);
CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_resolved_at ON coverage_suggestions(resolved_at) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_confidence ON coverage_suggestions(confidence DESC);
CREATE INDEX IF NOT EXISTS idx_coverage_suggestions_created_at ON coverage_suggestions(created_at DESC);

-- RLS Policies
ALTER TABLE coverage_surfaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE coverage_suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own coverage surfaces"
  ON coverage_surfaces FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert coverage surfaces"
  ON coverage_surfaces FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own coverage surfaces"
  ON coverage_surfaces FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view their own coverage suggestions"
  ON coverage_suggestions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert coverage suggestions"
  ON coverage_suggestions FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own coverage suggestions"
  ON coverage_suggestions FOR UPDATE
  USING (auth.uid() = user_id);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_coverage_surfaces_updated_at
  BEFORE UPDATE ON coverage_surfaces
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Add coverage_last_suggestion_shown to user_preferences if table exists
DO $$
BEGIN
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'user_preferences') THEN
    ALTER TABLE user_preferences
    ADD COLUMN IF NOT EXISTS coverage_last_suggestion_shown TIMESTAMPTZ;
  END IF;
END $$;



-- ============================================

-- Migration: 112_obligation_memory.sql
/**
 * PERMANENT OWNERSHIP LAYER - Obligation Memory
 * 
 * PHASE 1: Obligation Memory
 * Tracks recurring obligations so users don't have to remember them
 */

-- Obligations: Things the system remembers so the user doesn't have to
CREATE TABLE IF NOT EXISTS obligations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'subscription',
    'payment',
    'account',
    'document',
    'renewal',
    'service'
  )),
  related_domain TEXT,
  recurrence TEXT CHECK (recurrence IN ('monthly', 'yearly', 'irregular', 'unknown')),
  risk_level TEXT NOT NULL DEFAULT 'medium' CHECK (risk_level IN ('low', 'medium', 'high')),
  last_handled_at TIMESTAMPTZ,
  next_expected_at TIMESTAMPTZ,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  source TEXT NOT NULL CHECK (source IN ('execution', 'discovery', 'user_declared')),
  responsibility_id UUID,
  goal_id UUID,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_obligations_user_id ON obligations(user_id);
CREATE INDEX IF NOT EXISTS idx_obligations_category ON obligations(category);
CREATE INDEX IF NOT EXISTS idx_obligations_next_expected_at ON obligations(next_expected_at) WHERE next_expected_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_obligations_recurrence ON obligations(recurrence);
CREATE INDEX IF NOT EXISTS idx_obligations_risk_level ON obligations(risk_level);
CREATE INDEX IF NOT EXISTS idx_obligations_responsibility_id ON obligations(responsibility_id) WHERE responsibility_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_obligations_goal_id ON obligations(goal_id) WHERE goal_id IS NOT NULL;

-- Add foreign key constraints if tables exist (run after dependencies are created)
DO $$
BEGIN
  -- Add FK to responsibilities if table exists
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'responsibilities') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints 
      WHERE constraint_name = 'obligations_responsibility_id_fkey'
    ) THEN
      ALTER TABLE obligations
      ADD CONSTRAINT obligations_responsibility_id_fkey
      FOREIGN KEY (responsibility_id) REFERENCES public.responsibilities(id) ON DELETE SET NULL;
    END IF;
  END IF;

  -- Add FK to goals if table exists
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'goals') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints 
      WHERE constraint_name = 'obligations_goal_id_fkey'
    ) THEN
      ALTER TABLE obligations
      ADD CONSTRAINT obligations_goal_id_fkey
      FOREIGN KEY (goal_id) REFERENCES public.goals(id) ON DELETE SET NULL;
    END IF;
  END IF;
END $$;

-- RLS Policies
ALTER TABLE obligations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own obligations"
  ON obligations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert obligations"
  ON obligations FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own obligations"
  ON obligations FOR UPDATE
  USING (auth.uid() = user_id);

-- Prevention History: Problems avoided, not just actions taken
CREATE TABLE IF NOT EXISTS prevention_history (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  obligation_id TEXT REFERENCES obligations(id) ON DELETE SET NULL,
  prevention_type TEXT NOT NULL CHECK (prevention_type IN (
    'prevented_charge',
    'avoided_follow_up',
    'auto_handled_renewal',
    'caught_price_increase',
    'prevented_duplicate',
    'other'
  )),
  description TEXT NOT NULL, -- Consumer-friendly description
  estimated_value DECIMAL(10, 2), -- Estimated money/time saved
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_prevention_history_user_id ON prevention_history(user_id);
CREATE INDEX IF NOT EXISTS idx_prevention_history_obligation_id ON prevention_history(obligation_id);
CREATE INDEX IF NOT EXISTS idx_prevention_history_occurred_at ON prevention_history(occurred_at DESC);

-- RLS Policies
ALTER TABLE prevention_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own prevention history"
  ON prevention_history FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert prevention history"
  ON prevention_history FOR INSERT
  WITH CHECK (true);

-- User Trust Level: Tracks trust transition after successful outcomes
CREATE TABLE IF NOT EXISTS user_trust_levels (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  autonomous_outcomes_count INTEGER NOT NULL DEFAULT 0,
  trust_level TEXT NOT NULL DEFAULT 'review_before' CHECK (trust_level IN (
    'review_before',
    'handle_unless_review',
    'fully_autonomous'
  )),
  last_trust_update_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_trust_levels_trust_level ON user_trust_levels(trust_level);

-- RLS Policies
ALTER TABLE user_trust_levels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own trust level"
  ON user_trust_levels FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can update trust levels"
  ON user_trust_levels FOR UPDATE
  USING (true);

-- Forgetting Index: Tracks what users stop interacting with
CREATE TABLE IF NOT EXISTS forgetting_index (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  last_interaction_at TIMESTAMPTZ NOT NULL,
  marked_automatic_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, category)
);

CREATE INDEX IF NOT EXISTS idx_forgetting_index_user_id ON forgetting_index(user_id);
CREATE INDEX IF NOT EXISTS idx_forgetting_index_last_interaction_at ON forgetting_index(last_interaction_at);

-- RLS Policies
ALTER TABLE forgetting_index ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own forgetting index"
  ON forgetting_index FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can update forgetting index"
  ON forgetting_index FOR UPDATE
  USING (true);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_obligation_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_obligations_updated_at
  BEFORE UPDATE ON obligations
  FOR EACH ROW
  EXECUTE FUNCTION update_obligation_updated_at();

CREATE TRIGGER update_user_trust_levels_updated_at
  BEFORE UPDATE ON user_trust_levels
  FOR EACH ROW
  EXECUTE FUNCTION update_obligation_updated_at();

CREATE TRIGGER update_forgetting_index_updated_at
  BEFORE UPDATE ON forgetting_index
  FOR EACH ROW
  EXECUTE FUNCTION update_obligation_updated_at();



-- ============================================

-- Migration: 113_trust_infrastructure.sql
/**
 * TRUST INFRASTRUCTURE LAYER
 * 
 * Makes ExecutionOS safe, reversible, explainable, and accountable
 */

-- ActionRecord: Every real-world change creates a record with reversibility info
CREATE TABLE IF NOT EXISTS action_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL, -- References execution_runs(id) if exists
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID, -- References goals(id) if exists
  domain TEXT NOT NULL,
  action_type TEXT NOT NULL, -- 'cancel_subscription', 'send_email', 'submit_form', 'download', etc.
  action_description TEXT NOT NULL, -- Human-readable description
  reversible BOOLEAN NOT NULL DEFAULT false,
  reversal_method TEXT CHECK (reversal_method IN ('browser_path', 'email', 'support', 'api', 'none')),
  reversal_path TEXT, -- Specific path/instructions for reversal
  reversal_window_minutes INTEGER, -- Minutes until action becomes irreversible
  performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_at TIMESTAMPTZ, -- When verification confirmed the action
  reversal_attempted_at TIMESTAMPTZ,
  reversal_succeeded_at TIMESTAMPTZ,
  confidence_level TEXT NOT NULL DEFAULT 'needs_review' CHECK (confidence_level IN ('certain', 'very_likely', 'needs_review')),
  proof_json JSONB DEFAULT '{}', -- Screenshots, receipts, confirmation pages
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_action_records_run_id ON action_records(run_id);
CREATE INDEX IF NOT EXISTS idx_action_records_user_id ON action_records(user_id);
CREATE INDEX IF NOT EXISTS idx_action_records_goal_id ON action_records(goal_id) WHERE goal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_action_records_reversible ON action_records(reversible) WHERE reversible = true;
CREATE INDEX IF NOT EXISTS idx_action_records_performed_at ON action_records(performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_action_records_confidence_level ON action_records(confidence_level);

-- Add FK constraints if tables exist
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'execution_runs') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints 
      WHERE constraint_name = 'action_records_run_id_fkey'
    ) THEN
      ALTER TABLE action_records
      ADD CONSTRAINT action_records_run_id_fkey
      FOREIGN KEY (run_id) REFERENCES public.execution_runs(id) ON DELETE SET NULL;
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'goals') THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.table_constraints 
      WHERE constraint_name = 'action_records_goal_id_fkey'
    ) THEN
      ALTER TABLE action_records
      ADD CONSTRAINT action_records_goal_id_fkey
      FOREIGN KEY (goal_id) REFERENCES public.goals(id) ON DELETE SET NULL;
    END IF;
  END IF;
END $$;

-- RLS Policies
ALTER TABLE action_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own action records"
  ON action_records FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert action records"
  ON action_records FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own action records"
  ON action_records FOR UPDATE
  USING (auth.uid() = user_id);

-- Human-Readable Explanations: Non-technical explanations for each action
CREATE TABLE IF NOT EXISTS action_explanations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  action_record_id TEXT NOT NULL REFERENCES action_records(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  why_this_worked TEXT NOT NULL, -- Human-readable explanation
  confirmation_page TEXT, -- What page confirmed it
  signal_matched TEXT, -- What signal matched
  what_would_happen_otherwise TEXT, -- What would have happened without action
  technical_details JSONB DEFAULT '{}', -- Hidden technical details (not shown to user)
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_action_explanations_action_record_id ON action_explanations(action_record_id);
CREATE INDEX IF NOT EXISTS idx_action_explanations_user_id ON action_explanations(user_id);

-- RLS Policies
ALTER TABLE action_explanations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own action explanations"
  ON action_explanations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert action explanations"
  ON action_explanations FOR INSERT
  WITH CHECK (true);

-- Risk Previews: Pre-action risk assessment
CREATE TABLE IF NOT EXISTS risk_previews (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL,
  what_could_go_wrong TEXT NOT NULL,
  mitigation TEXT NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  shown_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_risk_previews_run_id ON risk_previews(run_id);
CREATE INDEX IF NOT EXISTS idx_risk_previews_user_id ON risk_previews(user_id);
CREATE INDEX IF NOT EXISTS idx_risk_previews_risk_level ON risk_previews(risk_level);

-- RLS Policies
ALTER TABLE risk_previews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own risk previews"
  ON risk_previews FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert risk previews"
  ON risk_previews FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Users can update their own risk previews"
  ON risk_previews FOR UPDATE
  USING (auth.uid() = user_id);

-- Accountability Log: Immutable timeline of all changes
CREATE TABLE IF NOT EXISTS accountability_log (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_record_id TEXT NOT NULL REFERENCES action_records(id) ON DELETE CASCADE,
  change_description TEXT NOT NULL, -- What changed
  verification_status TEXT NOT NULL CHECK (verification_status IN ('pending', 'verified', 'failed', 'reversed')),
  reversibility_status TEXT NOT NULL CHECK (reversibility_status IN ('reversible', 'reversing', 'reversed', 'irreversible', 'expired')),
  proof_available BOOLEAN NOT NULL DEFAULT false,
  proof_url TEXT,
  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Immutable: no updated_at, no UPDATE policy
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_accountability_log_user_id ON accountability_log(user_id);
CREATE INDEX IF NOT EXISTS idx_accountability_log_action_record_id ON accountability_log(action_record_id);
CREATE INDEX IF NOT EXISTS idx_accountability_log_logged_at ON accountability_log(logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_accountability_log_verification_status ON accountability_log(verification_status);

-- RLS Policies (read-only for accountability)
ALTER TABLE accountability_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own accountability log"
  ON accountability_log FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert accountability log"
  ON accountability_log FOR INSERT
  WITH CHECK (true);

-- No UPDATE policy - log is immutable

-- Recovery Actions: Automatic recovery attempts when verification fails
CREATE TABLE IF NOT EXISTS recovery_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  action_record_id TEXT NOT NULL REFERENCES action_records(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recovery_type TEXT NOT NULL CHECK (recovery_type IN ('retry', 'alternate_path', 'notify', 'manual_suggestion')),
  recovery_status TEXT NOT NULL DEFAULT 'pending' CHECK (recovery_status IN ('pending', 'attempting', 'succeeded', 'failed', 'escalated')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_attempted_at TIMESTAMPTZ,
  succeeded_at TIMESTAMPTZ,
  failure_reason TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recovery_actions_action_record_id ON recovery_actions(action_record_id);
CREATE INDEX IF NOT EXISTS idx_recovery_actions_user_id ON recovery_actions(user_id);
CREATE INDEX IF NOT EXISTS idx_recovery_actions_recovery_status ON recovery_actions(recovery_status) WHERE recovery_status IN ('pending', 'attempting');

-- RLS Policies
ALTER TABLE recovery_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own recovery actions"
  ON recovery_actions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert recovery actions"
  ON recovery_actions FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update recovery actions"
  ON recovery_actions FOR UPDATE
  USING (true);

-- Trigger to update updated_at for recovery_actions
CREATE OR REPLACE FUNCTION update_recovery_actions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_recovery_actions_updated_at
  BEFORE UPDATE ON recovery_actions
  FOR EACH ROW
  EXECUTE FUNCTION update_recovery_actions_updated_at();



-- ============================================

-- Migration: 114_policy_brain.sql
/**
 * POLICY BRAIN (DECISION AUTHORITY LAYER)
 * 
 * Users define preferences once. ExecutionOS makes consistent decisions forever.
 */

-- UserPolicy: User-defined decision rules
CREATE TABLE IF NOT EXISTS user_policies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('subscriptions', 'refunds', 'invoices', 'payments', 'accounts', 'communication')),
  action_rule TEXT NOT NULL DEFAULT 'ask' CHECK (action_rule IN ('auto', 'ask', 'never')),
  max_amount DECIMAL(10, 2), -- Maximum amount for auto-execution
  confidence_threshold TEXT NOT NULL DEFAULT 'very_likely' CHECK (confidence_threshold IN ('certain', 'very_likely', 'needs_review')),
  time_buffer_days INTEGER DEFAULT 0, -- Days to wait before auto-executing
  escalation_preference TEXT NOT NULL DEFAULT 'notify' CHECK (escalation_preference IN ('retry', 'notify', 'stop')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, category)
);

CREATE INDEX IF NOT EXISTS idx_user_policies_user_id ON user_policies(user_id);
CREATE INDEX IF NOT EXISTS idx_user_policies_category ON user_policies(category);

-- RLS Policies
ALTER TABLE user_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own policies"
  ON user_policies FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own policies"
  ON user_policies FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own policies"
  ON user_policies FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own policies"
  ON user_policies FOR DELETE
  USING (auth.uid() = user_id);

-- DecisionException: User corrections to prevent repeating mistakes
CREATE TABLE IF NOT EXISTS decision_exceptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('subscriptions', 'refunds', 'invoices', 'payments', 'accounts', 'communication')),
  override_action TEXT NOT NULL CHECK (override_action IN ('auto', 'ask', 'never')),
  reason TEXT, -- Why user overrode
  action_record_id TEXT REFERENCES action_records(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain, category)
);

CREATE INDEX IF NOT EXISTS idx_decision_exceptions_user_id ON decision_exceptions(user_id);
CREATE INDEX IF NOT EXISTS idx_decision_exceptions_domain_category ON decision_exceptions(domain, category);

-- RLS Policies
ALTER TABLE decision_exceptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own exceptions"
  ON decision_exceptions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own exceptions"
  ON decision_exceptions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own exceptions"
  ON decision_exceptions FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own exceptions"
  ON decision_exceptions FOR DELETE
  USING (auth.uid() = user_id);

-- PolicyLearning: Track approvals to suggest policy updates
CREATE TABLE IF NOT EXISTS policy_learning (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('subscriptions', 'refunds', 'invoices', 'payments', 'accounts', 'communication')),
  action_type TEXT NOT NULL,
  approved_count INTEGER NOT NULL DEFAULT 0,
  total_asked_count INTEGER NOT NULL DEFAULT 0,
  last_approved_at TIMESTAMPTZ,
  suggestion_shown_at TIMESTAMPTZ,
  suggestion_accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, category, action_type)
);

CREATE INDEX IF NOT EXISTS idx_policy_learning_user_id ON policy_learning(user_id);
CREATE INDEX IF NOT EXISTS idx_policy_learning_category ON policy_learning(category);

-- RLS Policies
ALTER TABLE policy_learning ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own policy learning"
  ON policy_learning FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert policy learning"
  ON policy_learning FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update policy learning"
  ON policy_learning FOR UPDATE
  USING (true);

-- Trigger to update updated_at for user_policies
CREATE OR REPLACE FUNCTION update_user_policies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_user_policies_updated_at
  BEFORE UPDATE ON user_policies
  FOR EACH ROW
  EXECUTE FUNCTION update_user_policies_updated_at();

-- Trigger to update updated_at for policy_learning
CREATE OR REPLACE FUNCTION update_policy_learning_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_policy_learning_updated_at
  BEFORE UPDATE ON policy_learning
  FOR EACH ROW
  EXECUTE FUNCTION update_policy_learning_updated_at();

-- Default policies for new users (inserted via application logic, not trigger)



-- ============================================

-- Migration: 115_initiative_engine.sql
/**
 * INITIATIVE ENGINE (PROACTIVE WORK LAYER)
 * 
 * ExecutionOS generates valuable work without user request
 */

-- ObligationCandidate: Detected work opportunities
CREATE TABLE IF NOT EXISTS obligation_candidates (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('refund_pending', 'trial_ending', 'invoice_available', 'price_increase', 'account_inactivity', 'ticket_open', 'confirmation_needed', 'response_awaiting')),
  source TEXT NOT NULL CHECK (source IN ('email', 'account_portal', 'historical_pattern', 'calendar', 'previous_action')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  time_sensitivity TEXT NOT NULL DEFAULT 'low' CHECK (time_sensitivity IN ('low', 'medium', 'high', 'urgent')),
  user_impact_score INTEGER NOT NULL DEFAULT 0 CHECK (user_impact_score >= 0 AND user_impact_score <= 100),
  domain TEXT,
  description TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actionability_status TEXT NOT NULL DEFAULT 'pending' CHECK (actionability_status IN ('pending', 'safe_auto', 'medium_approval', 'unsafe_awareness', 'executed', 'dismissed')),
  executed_at TIMESTAMPTZ,
  goal_id UUID, -- References goals(id) if executed
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_obligation_candidates_user_id ON obligation_candidates(user_id);
CREATE INDEX IF NOT EXISTS idx_obligation_candidates_actionability_status ON obligation_candidates(actionability_status);
CREATE INDEX IF NOT EXISTS idx_obligation_candidates_time_sensitivity ON obligation_candidates(time_sensitivity);
CREATE INDEX IF NOT EXISTS idx_obligation_candidates_detected_at ON obligation_candidates(detected_at DESC);

-- RLS Policies
ALTER TABLE obligation_candidates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own obligation candidates"
  ON obligation_candidates FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert obligation candidates"
  ON obligation_candidates FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update obligation candidates"
  ON obligation_candidates FOR UPDATE
  USING (true);

-- UnfinishedOutcome: Track work that needs follow-up
CREATE TABLE IF NOT EXISTS unfinished_outcomes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  goal_id UUID, -- References goals(id) if exists
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('refund_promised', 'ticket_open', 'pending_confirmation', 'awaiting_response')),
  domain TEXT,
  description TEXT NOT NULL,
  expected_resolution_date TIMESTAMPTZ,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  check_count INTEGER NOT NULL DEFAULT 0,
  resolved_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_unfinished_outcomes_user_id ON unfinished_outcomes(user_id);
CREATE INDEX IF NOT EXISTS idx_unfinished_outcomes_resolved_at ON unfinished_outcomes(resolved_at) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_unfinished_outcomes_expected_resolution_date ON unfinished_outcomes(expected_resolution_date) WHERE resolved_at IS NULL;

-- RLS Policies
ALTER TABLE unfinished_outcomes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own unfinished outcomes"
  ON unfinished_outcomes FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert unfinished outcomes"
  ON unfinished_outcomes FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update unfinished outcomes"
  ON unfinished_outcomes FOR UPDATE
  USING (true);

-- PersonalPattern: Learned user behaviors
CREATE TABLE IF NOT EXISTS personal_patterns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pattern_type TEXT NOT NULL CHECK (pattern_type IN ('always_cancels_trials', 'always_downloads_invoices', 'always_disputes_charges', 'always_reviews_price_changes')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  occurrence_count INTEGER NOT NULL DEFAULT 0,
  last_observed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, pattern_type)
);

CREATE INDEX IF NOT EXISTS idx_personal_patterns_user_id ON personal_patterns(user_id);
CREATE INDEX IF NOT EXISTS idx_personal_patterns_pattern_type ON personal_patterns(pattern_type);

-- RLS Policies
ALTER TABLE personal_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own personal patterns"
  ON personal_patterns FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert personal patterns"
  ON personal_patterns FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update personal patterns"
  ON personal_patterns FOR UPDATE
  USING (true);

-- InitiativeFeed: Chronological feed of proactive actions
CREATE TABLE IF NOT EXISTS initiative_feed (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feed_type TEXT NOT NULL CHECK (feed_type IN ('handled_automatically', 'followed_up_automatically', 'prevented_automatically')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  domain TEXT,
  goal_id UUID, -- References goals(id) if exists
  obligation_candidate_id TEXT REFERENCES obligation_candidates(id) ON DELETE SET NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_initiative_feed_user_id ON initiative_feed(user_id);
CREATE INDEX IF NOT EXISTS idx_initiative_feed_occurred_at ON initiative_feed(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_initiative_feed_feed_type ON initiative_feed(feed_type);

-- RLS Policies
ALTER TABLE initiative_feed ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own initiative feed"
  ON initiative_feed FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert initiative feed"
  ON initiative_feed FOR INSERT
  WITH CHECK (true);

-- Trigger to update updated_at for personal_patterns
CREATE OR REPLACE FUNCTION update_personal_patterns_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_personal_patterns_updated_at
  BEFORE UPDATE ON personal_patterns
  FOR EACH ROW
  EXECUTE FUNCTION update_personal_patterns_updated_at();



-- ============================================

-- Migration: 116_guarantee_system.sql
/**
 * GUARANTEE SYSTEM (TEMPORAL OWNERSHIP LAYER)
 * 
 * ExecutionOS maintains permanent user outcomes over time
 * A Guarantee is a standing promise continuously upheld
 */

-- Guarantees: Standing promises continuously upheld
CREATE TABLE IF NOT EXISTS guarantees (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN (
    'subscription_protection',
    'invoice_collection',
    'refund_follow_up',
    'price_monitoring',
    'account_security',
    'trial_management',
    'billing_correction',
    'support_ticket_tracking',
    'custom'
  )),
  description TEXT NOT NULL,
  scope TEXT NOT NULL, -- e.g., "all subscriptions", "all invoices", "all refunds"
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'watching', 'degraded', 'broken')),
  last_maintained_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  next_check_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '1 day',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_guarantees_user_id ON guarantees(user_id);
CREATE INDEX IF NOT EXISTS idx_guarantees_status ON guarantees(status);
CREATE INDEX IF NOT EXISTS idx_guarantees_next_check_at ON guarantees(next_check_at) WHERE status IN ('active', 'watching', 'degraded');
CREATE INDEX IF NOT EXISTS idx_guarantees_type ON guarantees(type);

-- RLS Policies
ALTER TABLE guarantees ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own guarantees"
  ON guarantees FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert guarantees"
  ON guarantees FOR INSERT
  WITH CHECK (true);

CREATE POLICY "System can update guarantees"
  ON guarantees FOR UPDATE
  USING (true);

-- Guarantee Dependencies: Track what a guarantee depends on
CREATE TABLE IF NOT EXISTS guarantee_dependencies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  guarantee_id TEXT NOT NULL REFERENCES guarantees(id) ON DELETE CASCADE,
  dependency_type TEXT NOT NULL CHECK (dependency_type IN ('connection', 'policy', 'coverage', 'responsibility')),
  dependency_id TEXT NOT NULL, -- References connectors.id, user_policies.id, coverage_surfaces.id, or responsibilities.id
  required BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'healthy' CHECK (status IN ('healthy', 'weak', 'broken')),
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_guarantee_dependencies_guarantee_id ON guarantee_dependencies(guarantee_id);
CREATE INDEX IF NOT EXISTS idx_guarantee_dependencies_status ON guarantee_dependencies(status) WHERE status != 'healthy';

-- RLS Policies
ALTER TABLE guarantee_dependencies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view dependencies of their guarantees"
  ON guarantee_dependencies FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM guarantees
      WHERE guarantees.id = guarantee_dependencies.guarantee_id
      AND guarantees.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage dependencies"
  ON guarantee_dependencies FOR ALL
  USING (true);

-- Guarantee Maintenance Log: Track maintenance actions
CREATE TABLE IF NOT EXISTS guarantee_maintenance_log (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  guarantee_id TEXT NOT NULL REFERENCES guarantees(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (action_type IN ('detected_threat', 'repaired', 'spawned_responsibility', 'escalated', 'status_changed')),
  description TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  responsibility_id UUID, -- References responsibilities(id) if spawned
  goal_id UUID, -- References goals(id) if action created goal
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_guarantee_maintenance_log_guarantee_id ON guarantee_maintenance_log(guarantee_id);
CREATE INDEX IF NOT EXISTS idx_guarantee_maintenance_log_occurred_at ON guarantee_maintenance_log(occurred_at DESC);

-- RLS Policies
ALTER TABLE guarantee_maintenance_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view maintenance log of their guarantees"
  ON guarantee_maintenance_log FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM guarantees
      WHERE guarantees.id = guarantee_maintenance_log.guarantee_id
      AND guarantees.user_id = auth.uid()
    )
  );

CREATE POLICY "System can insert maintenance log"
  ON guarantee_maintenance_log FOR INSERT
  WITH CHECK (true);

-- Guarantee Suggestions: System-suggested guarantees based on behavior
CREATE TABLE IF NOT EXISTS guarantee_suggestions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  scope TEXT NOT NULL,
  reason TEXT NOT NULL, -- Why this guarantee is suggested
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5,
  source TEXT NOT NULL CHECK (source IN ('repeated_actions', 'learned_pattern', 'risk_signal', 'guard_created')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  accepted_at TIMESTAMPTZ,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_guarantee_suggestions_user_id ON guarantee_suggestions(user_id);
CREATE INDEX IF NOT EXISTS idx_guarantee_suggestions_status ON guarantee_suggestions(status) WHERE status = 'pending';

-- RLS Policies
ALTER TABLE guarantee_suggestions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own guarantee suggestions"
  ON guarantee_suggestions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their guarantee suggestions"
  ON guarantee_suggestions FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "System can insert guarantee suggestions"
  ON guarantee_suggestions FOR INSERT
  WITH CHECK (true);

-- Trigger to update updated_at for guarantees
CREATE OR REPLACE FUNCTION update_guarantees_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_guarantees_updated_at
  BEFORE UPDATE ON guarantees
  FOR EACH ROW
  EXECUTE FUNCTION update_guarantees_updated_at();



-- ============================================

-- Migration: 117_finops_enterprise.sql
/**
 * FINOPS ENTERPRISE SUITE
 * 
 * Enterprise-ready FinOps Guardrails product
 */

-- Org-scoped guarantees (extends guarantees table)
ALTER TABLE guarantees ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_guarantees_organization_id ON guarantees(organization_id) WHERE organization_id IS NOT NULL;

-- FinOps Guarantee Templates: Pre-defined enterprise guarantees
CREATE TABLE IF NOT EXISTS finops_guarantee_templates (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  name TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL,
  description TEXT NOT NULL,
  scope_template TEXT NOT NULL, -- Template for scope (e.g., "all invoices for {vendors}")
  default_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.8,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Insert default FinOps guarantees
INSERT INTO finops_guarantee_templates (name, type, description, scope_template) VALUES
  ('all_invoices_collected', 'invoice_collection', 'All invoices collected', 'all invoices for {vendors}'),
  ('no_unapproved_renewals', 'subscription_protection', 'No unapproved renewals', 'all subscriptions for {vendors}'),
  ('subscription_waste_prevention', 'subscription_protection', 'Subscription waste prevention', 'all subscriptions for {vendors}')
ON CONFLICT (name) DO NOTHING;

-- Org FinOps Configuration
CREATE TABLE IF NOT EXISTS org_finops_config (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  approval_threshold_amount DECIMAL(10, 2), -- Amount threshold for owner approval
  auto_cancel_threshold DECIMAL(10, 2), -- Auto-cancel threshold under policy
  escalation_hours INTEGER NOT NULL DEFAULT 24, -- Hours before escalation to owner
  evidence_storage_path TEXT, -- Where invoices are stored
  enabled BOOLEAN NOT NULL DEFAULT false,
  setup_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id)
);

CREATE INDEX IF NOT EXISTS idx_org_finops_config_org_id ON org_finops_config(organization_id);

-- RLS Policies
ALTER TABLE org_finops_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view finops config"
  ON org_finops_config FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_finops_config.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can update finops config"
  ON org_finops_config FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_finops_config.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- Org Vendor Connections: Track which vendors are protected
CREATE TABLE IF NOT EXISTS org_vendor_connections (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  vendor_name TEXT NOT NULL,
  domain TEXT NOT NULL,
  connected_by_user_id UUID NOT NULL REFERENCES auth.users(id),
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error')),
  device_session_id TEXT, -- References device_sessions if exists
  metadata JSONB DEFAULT '{}',
  UNIQUE(organization_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_org_vendor_connections_org_id ON org_vendor_connections(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_vendor_connections_status ON org_vendor_connections(status);

-- RLS Policies
ALTER TABLE org_vendor_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view vendor connections"
  ON org_vendor_connections FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_vendor_connections.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org members can create vendor connections"
  ON org_vendor_connections FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_vendor_connections.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

-- Approval Routing Rules: Define who approves what
CREATE TABLE IF NOT EXISTS approval_routing_rules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('amount_threshold', 'risk_level', 'action_type')),
  threshold_value DECIMAL(10, 2), -- For amount_threshold
  route_to_role TEXT NOT NULL CHECK (route_to_role IN ('owner', 'admin', 'operator')),
  escalation_hours INTEGER, -- Hours before escalation
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_routing_rules_org_id ON approval_routing_rules(organization_id);

-- RLS Policies
ALTER TABLE approval_routing_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view routing rules"
  ON approval_routing_rules FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = approval_routing_rules.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage routing rules"
  ON approval_routing_rules FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = approval_routing_rules.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- Deployment Proof Pack: Track deployment completion
CREATE TABLE IF NOT EXISTS deployment_proof_packs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  deployment_type TEXT NOT NULL DEFAULT 'finops' CHECK (deployment_type IN ('finops')),
  connected_vendors_count INTEGER NOT NULL DEFAULT 0,
  policies_set_count INTEGER NOT NULL DEFAULT 0,
  guarantees_enabled_count INTEGER NOT NULL DEFAULT 0,
  first_invoice_captured_at TIMESTAMPTZ,
  audit_trail_link TEXT,
  proof_json JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_deployment_proof_packs_org_id ON deployment_proof_packs(organization_id);

-- RLS Policies
ALTER TABLE deployment_proof_packs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view proof packs"
  ON deployment_proof_packs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = deployment_proof_packs.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_org_finops_config_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_org_finops_config_updated_at
  BEFORE UPDATE ON org_finops_config
  FOR EACH ROW
  EXECUTE FUNCTION update_org_finops_config_updated_at();

CREATE TRIGGER update_approval_routing_rules_updated_at
  BEFORE UPDATE ON approval_routing_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_org_finops_config_updated_at();

CREATE TRIGGER update_deployment_proof_packs_updated_at
  BEFORE UPDATE ON deployment_proof_packs
  FOR EACH ROW
  EXECUTE FUNCTION update_org_finops_config_updated_at();



-- ============================================

-- Migration: 118_operations_inbox.sql
/**
 * OPERATIONS INBOX LAYER (SYSTEM OF WORK)
 * 
 * ExecutionOS becomes the company's operations inbox
 */

-- OperationItem: Unit of operational responsibility
CREATE TABLE IF NOT EXISTS operation_items (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('email', 'webhook', 'api', 'executionos', 'portal', 'manual')),
  category TEXT NOT NULL DEFAULT 'unknown' CHECK (category IN ('billing', 'refund', 'access', 'vendor', 'compliance', 'account', 'unknown')),
  summary TEXT NOT NULL,
  details JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'triaging', 'assigned', 'executing', 'waiting', 'resolved')),
  assigned_to_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  handled_by TEXT NOT NULL DEFAULT 'human' CHECK (handled_by IN ('system', 'human')),
  related_run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  related_guarantee_id TEXT REFERENCES guarantees(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  due_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  resolution_summary TEXT,
  resolution_proof_id TEXT, -- References proof_anchors or action_records
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operation_items_org_id ON operation_items(organization_id);
CREATE INDEX IF NOT EXISTS idx_operation_items_status ON operation_items(status);
CREATE INDEX IF NOT EXISTS idx_operation_items_assigned_to ON operation_items(assigned_to_user_id) WHERE assigned_to_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_operation_items_category ON operation_items(category);
CREATE INDEX IF NOT EXISTS idx_operation_items_priority ON operation_items(priority);
CREATE INDEX IF NOT EXISTS idx_operation_items_due_at ON operation_items(due_at) WHERE due_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_operation_items_created_at ON operation_items(created_at DESC);

-- RLS Policies
ALTER TABLE operation_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view operation items"
  ON operation_items FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = operation_items.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org members can create operation items"
  ON operation_items FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = operation_items.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org members can update operation items"
  ON operation_items FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = operation_items.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

-- OperationItem Triage Log: Track triage decisions
CREATE TABLE IF NOT EXISTS operation_item_triage_log (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  operation_item_id TEXT NOT NULL REFERENCES operation_items(id) ON DELETE CASCADE,
  decision TEXT NOT NULL CHECK (decision IN ('system_auto', 'system_with_approval', 'human_operator', 'human_owner')),
  reason TEXT NOT NULL,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5,
  triaged_by_user_id UUID REFERENCES auth.users(id),
  triaged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_operation_item_triage_log_item_id ON operation_item_triage_log(operation_item_id);
CREATE INDEX IF NOT EXISTS idx_operation_item_triage_log_decision ON operation_item_triage_log(decision);

-- RLS Policies
ALTER TABLE operation_item_triage_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view triage log"
  ON operation_item_triage_log FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM operation_items
      WHERE operation_items.id = operation_item_triage_log.operation_item_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = operation_items.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can insert triage log"
  ON operation_item_triage_log FOR INSERT
  WITH CHECK (true);

-- OperationItem Assignment History: Track assignment changes
CREATE TABLE IF NOT EXISTS operation_item_assignments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  operation_item_id TEXT NOT NULL REFERENCES operation_items(id) ON DELETE CASCADE,
  assigned_to_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_by_user_id UUID REFERENCES auth.users(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  unassigned_at TIMESTAMPTZ,
  reason TEXT,
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_operation_item_assignments_item_id ON operation_item_assignments(operation_item_id);
CREATE INDEX IF NOT EXISTS idx_operation_item_assignments_assigned_to ON operation_item_assignments(assigned_to_user_id) WHERE unassigned_at IS NULL;

-- RLS Policies
ALTER TABLE operation_item_assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view assignments"
  ON operation_item_assignments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM operation_items
      WHERE operation_items.id = operation_item_assignments.operation_item_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = operation_items.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Org members can create assignments"
  ON operation_item_assignments FOR INSERT
  WITH CHECK (true);

-- Email Ingestion Rules: Map email patterns to OperationItems
CREATE TABLE IF NOT EXISTS email_ingestion_rules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  pattern_type TEXT NOT NULL CHECK (pattern_type IN ('subject', 'from', 'body', 'attachment')),
  pattern TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('billing', 'refund', 'access', 'vendor', 'compliance', 'account')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  auto_triage_decision TEXT CHECK (auto_triage_decision IN ('system_auto', 'system_with_approval', 'human_operator', 'human_owner')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_ingestion_rules_org_id ON email_ingestion_rules(organization_id);
CREATE INDEX IF NOT EXISTS idx_email_ingestion_rules_enabled ON email_ingestion_rules(enabled) WHERE enabled = true;

-- RLS Policies
ALTER TABLE email_ingestion_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view email rules"
  ON email_ingestion_rules FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = email_ingestion_rules.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage email rules"
  ON email_ingestion_rules FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = email_ingestion_rules.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- Webhook Ingestion Endpoints: External tools send events
CREATE TABLE IF NOT EXISTS webhook_ingestion_endpoints (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  endpoint_path TEXT NOT NULL UNIQUE,
  secret_token TEXT NOT NULL,
  category_mapping JSONB DEFAULT '{}', -- Maps webhook event types to categories
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_ingestion_endpoints_org_id ON webhook_ingestion_endpoints(organization_id);
CREATE INDEX IF NOT EXISTS idx_webhook_ingestion_endpoints_path ON webhook_ingestion_endpoints(endpoint_path);

-- RLS Policies
ALTER TABLE webhook_ingestion_endpoints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org admins can manage webhook endpoints"
  ON webhook_ingestion_endpoints FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = webhook_ingestion_endpoints.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- Triggers
CREATE OR REPLACE FUNCTION update_operation_items_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_operation_items_updated_at
  BEFORE UPDATE ON operation_items
  FOR EACH ROW
  EXECUTE FUNCTION update_operation_items_updated_at();

CREATE TRIGGER update_email_ingestion_rules_updated_at
  BEFORE UPDATE ON email_ingestion_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_operation_items_updated_at();

CREATE TRIGGER update_webhook_ingestion_endpoints_updated_at
  BEFORE UPDATE ON webhook_ingestion_endpoints
  FOR EACH ROW
  EXECUTE FUNCTION update_operation_items_updated_at();



-- ============================================

-- Migration: 119_preventive_operations_brain.sql
/**
 * PREVENTIVE OPERATIONS BRAIN
 * 
 * Predict and eliminate operational work before it exists
 */

-- PredictedEvent: Future operational issues that don't exist yet
CREATE TABLE IF NOT EXISTS predicted_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('billing', 'renewal', 'invoice', 'access', 'vendor', 'compliance', 'account')),
  predicted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expected_occurrence_at TIMESTAMPTZ NOT NULL,
  expected_impact TEXT NOT NULL, -- Human-readable description of what would happen
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  prevention_possible BOOLEAN NOT NULL DEFAULT true,
  source_signals JSONB DEFAULT '{}', -- Array of signal IDs/types that led to prediction
  status TEXT NOT NULL DEFAULT 'watching' CHECK (status IN ('watching', 'intervening', 'prevented', 'became_real', 'false_positive')),
  intervention_action_id TEXT, -- References preventive_actions(id) if intervention taken
  became_operation_item_id TEXT REFERENCES operation_items(id) ON DELETE SET NULL,
  prevented_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_predicted_events_org_id ON predicted_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_predicted_events_status ON predicted_events(status);
CREATE INDEX IF NOT EXISTS idx_predicted_events_category ON predicted_events(category);
CREATE INDEX IF NOT EXISTS idx_predicted_events_expected_occurrence ON predicted_events(expected_occurrence_at) WHERE status IN ('watching', 'intervening');
CREATE INDEX IF NOT EXISTS idx_predicted_events_confidence ON predicted_events(confidence DESC) WHERE status = 'watching';

-- RLS Policies
ALTER TABLE predicted_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view predicted events"
  ON predicted_events FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = predicted_events.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage predicted events"
  ON predicted_events FOR ALL
  USING (true);

-- PredictiveSignals: Signals that contribute to predictions
CREATE TABLE IF NOT EXISTS predictive_signals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  signal_type TEXT NOT NULL CHECK (signal_type IN (
    'historical_operation_item',
    'guarantee_degradation',
    'billing_cycle',
    'vendor_pattern',
    'refund_history',
    'payment_retry',
    'trial_expiration',
    'silence_anomaly',
    'calendar_event',
    'obligation_candidate'
  )),
  domain TEXT,
  category TEXT NOT NULL,
  signal_data JSONB DEFAULT '{}',
  risk_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (risk_score >= 0 AND risk_score <= 1),
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_predictive_signals_org_id ON predictive_signals(organization_id);
CREATE INDEX IF NOT EXISTS idx_predictive_signals_type ON predictive_signals(signal_type);
CREATE INDEX IF NOT EXISTS idx_predictive_signals_category ON predictive_signals(category);
CREATE INDEX IF NOT EXISTS idx_predictive_signals_risk_score ON predictive_signals(risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_predictive_signals_detected_at ON predictive_signals(detected_at DESC);

-- RLS Policies
ALTER TABLE predictive_signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view predictive signals"
  ON predictive_signals FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = predictive_signals.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage predictive signals"
  ON predictive_signals FOR ALL
  USING (true);

-- PreventiveActions: Actions taken to prevent predicted events
CREATE TABLE IF NOT EXISTS preventive_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  predicted_event_id TEXT REFERENCES predicted_events(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL CHECK (action_type IN (
    'pre_cancel_renewal',
    'request_invoice_early',
    're_authorize_payment',
    'confirm_account_status',
    'ask_vendor_clarification',
    'pre_escalate_support',
    'update_payment_method',
    'verify_subscription_status'
  )),
  action_description TEXT NOT NULL,
  executed_at TIMESTAMPTZ,
  execution_run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  outcome TEXT CHECK (outcome IN ('prevented', 'failed', 'partial', 'pending')),
  outcome_details JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_preventive_actions_org_id ON preventive_actions(organization_id);
CREATE INDEX IF NOT EXISTS idx_preventive_actions_predicted_event_id ON preventive_actions(predicted_event_id);
CREATE INDEX IF NOT EXISTS idx_preventive_actions_outcome ON preventive_actions(outcome) WHERE outcome IS NOT NULL;

-- RLS Policies
ALTER TABLE preventive_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view preventive actions"
  ON preventive_actions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = preventive_actions.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage preventive actions"
  ON preventive_actions FOR ALL
  USING (true);

-- PreventiveOutcomes: Track feedback on predictions
CREATE TABLE IF NOT EXISTS preventive_outcomes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  predicted_event_id TEXT NOT NULL REFERENCES predicted_events(id) ON DELETE CASCADE,
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('prevented', 'false_positive', 'unavoidable', 'became_real')),
  outcome_details JSONB DEFAULT '{}',
  confidence_adjustment DECIMAL(3, 2), -- How much to adjust confidence (+ or -)
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX IF NOT EXISTS idx_preventive_outcomes_predicted_event_id ON preventive_outcomes(predicted_event_id);
CREATE INDEX IF NOT EXISTS idx_preventive_outcomes_type ON preventive_outcomes(outcome_type);

-- RLS Policies
ALTER TABLE preventive_outcomes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view preventive outcomes"
  ON preventive_outcomes FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM predicted_events
      WHERE predicted_events.id = preventive_outcomes.predicted_event_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = predicted_events.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage preventive outcomes"
  ON preventive_outcomes FOR ALL
  USING (true);

-- Add preventive_authority to user_policies
ALTER TABLE user_policies ADD COLUMN IF NOT EXISTS preventive_authority TEXT CHECK (preventive_authority IN ('never_intervene', 'ask_first', 'safe_interventions_auto', 'full_prevention_auto'));

-- Add prevented_count to guarantees
ALTER TABLE guarantees ADD COLUMN IF NOT EXISTS prevented_count INTEGER NOT NULL DEFAULT 0;

-- Triggers
CREATE OR REPLACE FUNCTION update_predicted_events_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_predicted_events_updated_at
  BEFORE UPDATE ON predicted_events
  FOR EACH ROW
  EXECUTE FUNCTION update_predicted_events_updated_at();

CREATE TRIGGER update_preventive_actions_updated_at
  BEFORE UPDATE ON preventive_actions
  FOR EACH ROW
  EXECUTE FUNCTION update_predicted_events_updated_at();



-- ============================================

-- Migration: 120_economic_control_engine.sql
/**
 * ECONOMIC CONTROL ENGINE
 * 
 * Continuously shape operational and financial state
 */

-- OrgStateSnapshot: Daily snapshots of organizational state
CREATE TABLE IF NOT EXISTS org_state_snapshots (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  subscription_spend DECIMAL(10, 2) NOT NULL DEFAULT 0,
  recurring_commitments INTEGER NOT NULL DEFAULT 0,
  vendor_count INTEGER NOT NULL DEFAULT 0,
  operational_load INTEGER NOT NULL DEFAULT 0, -- Number of active operation items
  predicted_load_7d INTEGER NOT NULL DEFAULT 0,
  predicted_spend_30d DECIMAL(10, 2) NOT NULL DEFAULT 0,
  risk_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (risk_score >= 0 AND risk_score <= 1),
  efficiency_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (efficiency_score >= 0 AND efficiency_score <= 1),
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_state_snapshots_org_id ON org_state_snapshots(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_state_snapshots_timestamp ON org_state_snapshots(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_org_state_snapshots_org_timestamp ON org_state_snapshots(organization_id, timestamp DESC);

-- RLS Policies
ALTER TABLE org_state_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view state snapshots"
  ON org_state_snapshots FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = org_state_snapshots.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage state snapshots"
  ON org_state_snapshots FOR ALL
  USING (true);

-- TrajectoryForecast: Forecasts of future state
CREATE TABLE IF NOT EXISTS trajectory_forecasts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  horizon TEXT NOT NULL CHECK (horizon IN ('7d', '30d', '90d')),
  expected_spend DECIMAL(10, 2) NOT NULL DEFAULT 0,
  expected_incidents INTEGER NOT NULL DEFAULT 0,
  expected_manual_work INTEGER NOT NULL DEFAULT 0,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  forecasted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_until TIMESTAMPTZ NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trajectory_forecasts_org_id ON trajectory_forecasts(organization_id);
CREATE INDEX IF NOT EXISTS idx_trajectory_forecasts_horizon ON trajectory_forecasts(horizon);
CREATE INDEX IF NOT EXISTS idx_trajectory_forecasts_valid_until ON trajectory_forecasts(valid_until) WHERE valid_until > NOW();

-- RLS Policies
ALTER TABLE trajectory_forecasts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view trajectory forecasts"
  ON trajectory_forecasts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = trajectory_forecasts.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage trajectory forecasts"
  ON trajectory_forecasts FOR ALL
  USING (true);

-- ControlObjectives: System objectives for optimization
CREATE TABLE IF NOT EXISTS control_objectives (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  objective_type TEXT NOT NULL CHECK (objective_type IN ('minimize', 'maximize')),
  metric_name TEXT NOT NULL CHECK (metric_name IN (
    'unexpected_spend',
    'unresolved_operations',
    'manual_workload',
    'guarantee_stability',
    'prevention_rate',
    'predictability'
  )),
  target_value DECIMAL(10, 2),
  current_value DECIMAL(10, 2),
  priority INTEGER NOT NULL DEFAULT 5 CHECK (priority >= 1 AND priority <= 10),
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, metric_name)
);

CREATE INDEX IF NOT EXISTS idx_control_objectives_org_id ON control_objectives(organization_id);
CREATE INDEX IF NOT EXISTS idx_control_objectives_enabled ON control_objectives(enabled) WHERE enabled = true;

-- RLS Policies
ALTER TABLE control_objectives ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view control objectives"
  ON control_objectives FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = control_objectives.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage control objectives"
  ON control_objectives FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = control_objectives.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- AdjustmentPlans: Plans to adjust organizational state
CREATE TABLE IF NOT EXISTS adjustment_plans (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  target_metric TEXT NOT NULL,
  reason TEXT NOT NULL,
  expected_impact DECIMAL(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executing', 'completed', 'cancelled')),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  actual_impact DECIMAL(10, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_adjustment_plans_org_id ON adjustment_plans(organization_id);
CREATE INDEX IF NOT EXISTS idx_adjustment_plans_status ON adjustment_plans(status) WHERE status IN ('pending', 'executing');

-- RLS Policies
ALTER TABLE adjustment_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view adjustment plans"
  ON adjustment_plans FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = adjustment_plans.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage adjustment plans"
  ON adjustment_plans FOR ALL
  USING (true);

-- AdjustmentActions: Individual actions within a plan
CREATE TABLE IF NOT EXISTS adjustment_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  adjustment_plan_id TEXT NOT NULL REFERENCES adjustment_plans(id) ON DELETE CASCADE,
  action_type TEXT NOT NULL CHECK (action_type IN (
    'downgrade_service',
    'consolidate_vendor',
    'pre_negotiate_renewal',
    'change_payment_timing',
    'request_invoice_batching',
    'enforce_policy_auto',
    'cancel_unused',
    'optimize_subscription'
  )),
  action_description TEXT NOT NULL,
  target_vendor TEXT,
  target_domain TEXT,
  expected_savings DECIMAL(10, 2),
  execution_run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executing', 'completed', 'failed', 'skipped')),
  executed_at TIMESTAMPTZ,
  actual_savings DECIMAL(10, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_adjustment_actions_plan_id ON adjustment_actions(adjustment_plan_id);
CREATE INDEX IF NOT EXISTS idx_adjustment_actions_status ON adjustment_actions(status) WHERE status IN ('pending', 'executing');

-- RLS Policies
ALTER TABLE adjustment_actions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view adjustment actions"
  ON adjustment_actions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM adjustment_plans
      WHERE adjustment_plans.id = adjustment_actions.adjustment_plan_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = adjustment_plans.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage adjustment actions"
  ON adjustment_actions FOR ALL
  USING (true);

-- ForecastAccuracy: Track forecast vs actual
CREATE TABLE IF NOT EXISTS forecast_accuracy (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  forecast_id TEXT NOT NULL REFERENCES trajectory_forecasts(id) ON DELETE CASCADE,
  metric_name TEXT NOT NULL,
  forecasted_value DECIMAL(10, 2) NOT NULL,
  actual_value DECIMAL(10, 2) NOT NULL,
  divergence_percentage DECIMAL(5, 2) NOT NULL,
  measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_forecast_id ON forecast_accuracy(forecast_id);
CREATE INDEX IF NOT EXISTS idx_forecast_accuracy_divergence ON forecast_accuracy(divergence_percentage DESC);

-- RLS Policies
ALTER TABLE forecast_accuracy ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view forecast accuracy"
  ON forecast_accuracy FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM trajectory_forecasts
      WHERE trajectory_forecasts.id = forecast_accuracy.forecast_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = trajectory_forecasts.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage forecast accuracy"
  ON forecast_accuracy FOR ALL
  USING (true);

-- Add economic_authority to user_policies
ALTER TABLE user_policies ADD COLUMN IF NOT EXISTS economic_authority TEXT CHECK (economic_authority IN ('observe_only', 'recommend', 'gradual_auto', 'full_control'));

-- Triggers
CREATE OR REPLACE FUNCTION update_adjustment_plans_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_adjustment_plans_updated_at
  BEFORE UPDATE ON adjustment_plans
  FOR EACH ROW
  EXECUTE FUNCTION update_adjustment_plans_updated_at();

CREATE TRIGGER update_adjustment_actions_updated_at
  BEFORE UPDATE ON adjustment_actions
  FOR EACH ROW
  EXECUTE FUNCTION update_adjustment_plans_updated_at();

CREATE TRIGGER update_control_objectives_updated_at
  BEFORE UPDATE ON control_objectives
  FOR EACH ROW
  EXECUTE FUNCTION update_adjustment_plans_updated_at();



-- ============================================

-- Migration: 121_collective_intelligence.sql
/**
 * COLLECTIVE INTELLIGENCE ENGINE
 * 
 * Shared operational learning across all organizations
 */

-- GlobalSignal: Anonymized signals from all organizations
CREATE TABLE IF NOT EXISTS global_signals (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  signal_type TEXT NOT NULL CHECK (signal_type IN (
    'historical_operation_item',
    'guarantee_degradation',
    'billing_cycle',
    'vendor_pattern',
    'refund_history',
    'payment_retry',
    'trial_expiration',
    'silence_anomaly',
    'renewal_pattern',
    'price_change'
  )),
  category TEXT NOT NULL CHECK (category IN ('billing', 'refund', 'support', 'renewal', 'invoice')),
  vendor_fingerprint TEXT NOT NULL, -- Hashed canonical domain category
  surface_type TEXT, -- billing_portal, email_inbox, etc.
  timing_pattern JSONB DEFAULT '{}', -- e.g., {"days_between": 30, "pattern": "monthly"}
  impact_level TEXT NOT NULL CHECK (impact_level IN ('low', 'medium', 'high', 'critical')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  occurrences INTEGER NOT NULL DEFAULT 1,
  metadata JSONB DEFAULT '{}' CHECK (
    -- Privacy enforcement: no merchant names, amounts, or user identifiers
    NOT (metadata::text LIKE '%merchant%' OR metadata::text LIKE '%amount%' OR metadata::text LIKE '%user%' OR metadata::text LIKE '%email%')
  )
);

CREATE INDEX IF NOT EXISTS idx_global_signals_signal_type ON global_signals(signal_type);
CREATE INDEX IF NOT EXISTS idx_global_signals_category ON global_signals(category);
CREATE INDEX IF NOT EXISTS idx_global_signals_vendor_fingerprint ON global_signals(vendor_fingerprint);
CREATE INDEX IF NOT EXISTS idx_global_signals_last_seen_at ON global_signals(last_seen_at DESC);

-- RLS Policies - System only, no user access
ALTER TABLE global_signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage global signals"
  ON global_signals FOR ALL
  USING (true);

-- GlobalPattern: Aggregated patterns across organizations
CREATE TABLE IF NOT EXISTS global_patterns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  pattern_id TEXT NOT NULL UNIQUE,
  trigger_conditions JSONB NOT NULL, -- e.g., {"category": "renewal", "vendor_fingerprint": "hash", "timing": "after_refund_failure"}
  predicted_outcome TEXT NOT NULL,
  probability DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (probability >= 0 AND probability <= 1),
  average_lead_time_days INTEGER,
  reliability_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (reliability_score >= 0 AND reliability_score <= 1),
  occurrence_count INTEGER NOT NULL DEFAULT 0,
  first_detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_global_patterns_pattern_id ON global_patterns(pattern_id);
CREATE INDEX IF NOT EXISTS idx_global_patterns_probability ON global_patterns(probability DESC);
CREATE INDEX IF NOT EXISTS idx_global_patterns_reliability ON global_patterns(reliability_score DESC);

-- RLS Policies - System only
ALTER TABLE global_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage global patterns"
  ON global_patterns FOR ALL
  USING (true);

-- EarlyWarning: Warnings for organizations based on global patterns
CREATE TABLE IF NOT EXISTS early_warnings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  pattern_id TEXT NOT NULL REFERENCES global_patterns(pattern_id) ON DELETE CASCADE,
  likelihood DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (likelihood >= 0 AND likelihood <= 1),
  expected_time TIMESTAMPTZ NOT NULL,
  recommended_preparation TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'prepared', 'occurred', 'prevented', 'false_positive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_early_warnings_org_id ON early_warnings(organization_id);
CREATE INDEX IF NOT EXISTS idx_early_warnings_status ON early_warnings(status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_early_warnings_expected_time ON early_warnings(expected_time) WHERE status = 'active';

-- RLS Policies
ALTER TABLE early_warnings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view their early warnings"
  ON early_warnings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = early_warnings.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage early warnings"
  ON early_warnings FOR ALL
  USING (true);

-- PreemptiveStrategies: Strategies to prepare for predicted events
CREATE TABLE IF NOT EXISTS preemptive_strategies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  pattern_id TEXT NOT NULL REFERENCES global_patterns(pattern_id) ON DELETE CASCADE,
  strategy_type TEXT NOT NULL CHECK (strategy_type IN (
    'request_invoice_early',
    'confirm_billing_contact',
    'adjust_renewal_timing',
    'enforce_approval_rule',
    'change_monitoring_frequency',
    'pre_authorize_payment',
    'verify_account_status'
  )),
  strategy_description TEXT NOT NULL,
  effectiveness_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (effectiveness_score >= 0 AND effectiveness_score <= 1),
  usage_count INTEGER NOT NULL DEFAULT 0,
  success_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_preemptive_strategies_pattern_id ON preemptive_strategies(pattern_id);
CREATE INDEX IF NOT EXISTS idx_preemptive_strategies_effectiveness ON preemptive_strategies(effectiveness_score DESC);

-- RLS Policies - System only
ALTER TABLE preemptive_strategies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage preemptive strategies"
  ON preemptive_strategies FOR ALL
  USING (true);

-- PatternOutcomes: Track outcomes for pattern learning
CREATE TABLE IF NOT EXISTS pattern_outcomes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  pattern_id TEXT NOT NULL REFERENCES global_patterns(pattern_id) ON DELETE CASCADE,
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('prevented', 'occurred', 'false_positive')),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL, -- Nullable for privacy
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}' CHECK (
    -- Privacy enforcement
    NOT (metadata::text LIKE '%merchant%' OR metadata::text LIKE '%amount%' OR metadata::text LIKE '%user%' OR metadata::text LIKE '%email%')
  )
);

CREATE INDEX IF NOT EXISTS idx_pattern_outcomes_pattern_id ON pattern_outcomes(pattern_id);
CREATE INDEX IF NOT EXISTS idx_pattern_outcomes_outcome_type ON pattern_outcomes(outcome_type);

-- RLS Policies - System only
ALTER TABLE pattern_outcomes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage pattern outcomes"
  ON pattern_outcomes FOR ALL
  USING (true);

-- Privacy Validator Function: Enforces no PII in metadata
CREATE OR REPLACE FUNCTION validate_privacy_metadata()
RETURNS TRIGGER AS $$
BEGIN
  -- Check for forbidden keywords in metadata
  IF NEW.metadata::text ~* '(merchant|amount|user|email|company|organization|name|identifier)' THEN
    RAISE EXCEPTION 'Privacy violation: metadata contains forbidden identifiers';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply privacy validator to relevant tables
CREATE TRIGGER validate_global_signals_privacy
  BEFORE INSERT OR UPDATE ON global_signals
  FOR EACH ROW
  EXECUTE FUNCTION validate_privacy_metadata();

CREATE TRIGGER validate_pattern_outcomes_privacy
  BEFORE INSERT OR UPDATE ON pattern_outcomes
  FOR EACH ROW
  EXECUTE FUNCTION validate_privacy_metadata();

-- Triggers
CREATE OR REPLACE FUNCTION update_global_patterns_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.last_updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_global_patterns_updated_at
  BEFORE UPDATE ON global_patterns
  FOR EACH ROW
  EXECUTE FUNCTION update_global_patterns_updated_at();

CREATE TRIGGER update_preemptive_strategies_updated_at
  BEFORE UPDATE ON preemptive_strategies
  FOR EACH ROW
  EXECUTE FUNCTION update_global_patterns_updated_at();



-- ============================================

-- Migration: 122_commitment_ownership.sql
/**
 * COMMITMENT OWNERSHIP ENGINE
 * 
 * ExecutionOS tracks and enforces commitments - things expected to happen
 * in the future regardless of whether signals appear
 */

-- Commitment: Core entity for tracking operational promises
CREATE TABLE IF NOT EXISTS commitments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('billing', 'support', 'contract', 'compliance', 'vendor', 'internal')),
  expected_cadence TEXT NOT NULL CHECK (expected_cadence IN ('once', 'recurring', 'conditional')),
  expected_next_occurrence TIMESTAMPTZ NOT NULL,
  tolerance_window_hours INTEGER NOT NULL DEFAULT 24, -- Hours after expected time before violation
  owner_type TEXT NOT NULL CHECK (owner_type IN ('system', 'vendor', 'human')),
  source TEXT NOT NULL CHECK (source IN ('email', 'portal', 'manual', 'inferred', 'pattern')),
  status TEXT NOT NULL DEFAULT 'healthy' CHECK (status IN ('healthy', 'due_soon', 'overdue', 'violated')),
  guarantee_linked TEXT REFERENCES guarantees(id) ON DELETE SET NULL,
  created_from_pattern TEXT REFERENCES global_patterns(pattern_id) ON DELETE SET NULL,
  domain TEXT, -- Vendor domain if applicable
  metadata JSONB DEFAULT '{}',
  last_occurrence_at TIMESTAMPTZ,
  occurrence_count INTEGER NOT NULL DEFAULT 0,
  violation_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commitments_org_id ON commitments(organization_id);
CREATE INDEX IF NOT EXISTS idx_commitments_status ON commitments(status);
CREATE INDEX IF NOT EXISTS idx_commitments_expected_next ON commitments(expected_next_occurrence) WHERE status IN ('healthy', 'due_soon');
CREATE INDEX IF NOT EXISTS idx_commitments_guarantee ON commitments(guarantee_linked) WHERE guarantee_linked IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_commitments_category ON commitments(category);

-- RLS Policies
ALTER TABLE commitments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view commitments"
  ON commitments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = commitments.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org members can create commitments"
  ON commitments FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = commitments.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage commitments"
  ON commitments FOR ALL
  USING (true);

-- Commitment Occurrences: Track when commitments are fulfilled
CREATE TABLE IF NOT EXISTS commitment_occurrences (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  commitment_id TEXT NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  detected_via TEXT CHECK (detected_via IN ('signal', 'manual', 'verification', 'follow_up')),
  proof_id TEXT, -- Links to proof_anchors or action_records
  verified BOOLEAN NOT NULL DEFAULT false,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_commitment_occurrences_commitment ON commitment_occurrences(commitment_id);
CREATE INDEX IF NOT EXISTS idx_commitment_occurrences_occurred_at ON commitment_occurrences(occurred_at DESC);

-- RLS Policies
ALTER TABLE commitment_occurrences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view occurrences"
  ON commitment_occurrences FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM commitments
      WHERE commitments.id = commitment_occurrences.commitment_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = commitments.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage occurrences"
  ON commitment_occurrences FOR ALL
  USING (true);

-- Commitment Follow-ups: Track follow-up actions for overdue commitments
CREATE TABLE IF NOT EXISTS commitment_follow_ups (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  commitment_id TEXT NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  follow_up_type TEXT NOT NULL CHECK (follow_up_type IN ('email', 'portal_check', 'support_ticket', 'escalation')),
  action_description TEXT NOT NULL,
  execution_run_id TEXT REFERENCES execution_runs(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'executing', 'completed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_commitment_follow_ups_commitment ON commitment_follow_ups(commitment_id);
CREATE INDEX IF NOT EXISTS idx_commitment_follow_ups_status ON commitment_follow_ups(status) WHERE status IN ('pending', 'executing');

-- RLS Policies
ALTER TABLE commitment_follow_ups ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view follow-ups"
  ON commitment_follow_ups FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM commitments
      WHERE commitments.id = commitment_follow_ups.commitment_id
      AND EXISTS (
        SELECT 1 FROM organization_members
        WHERE organization_members.organization_id = commitments.organization_id
        AND organization_members.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "System can manage follow-ups"
  ON commitment_follow_ups FOR ALL
  USING (true);

-- Trust State: Track organization trust level with ExecutionOS
CREATE TABLE IF NOT EXISTS trust_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE UNIQUE,
  trust_level TEXT NOT NULL DEFAULT 'observer' CHECK (trust_level IN ('observer', 'assistant', 'operator', 'owner')),
  commitment_success_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.0 CHECK (commitment_success_rate >= 0 AND commitment_success_rate <= 100),
  total_commitments INTEGER NOT NULL DEFAULT 0,
  fulfilled_commitments INTEGER NOT NULL DEFAULT 0,
  violated_commitments INTEGER NOT NULL DEFAULT 0,
  days_at_current_level INTEGER NOT NULL DEFAULT 0,
  last_upgraded_at TIMESTAMPTZ,
  upgrade_criteria_met JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trust_states_org_id ON trust_states(organization_id);
CREATE INDEX IF NOT EXISTS idx_trust_states_level ON trust_states(trust_level);

-- RLS Policies
ALTER TABLE trust_states ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view trust state"
  ON trust_states FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = trust_states.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage trust states"
  ON trust_states FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_commitments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_commitments_updated_at
  BEFORE UPDATE ON commitments
  FOR EACH ROW
  EXECUTE FUNCTION update_commitments_updated_at();

CREATE TRIGGER update_trust_states_updated_at
  BEFORE UPDATE ON trust_states
  FOR EACH ROW
  EXECUTE FUNCTION update_commitments_updated_at();

-- Function: Calculate next occurrence for recurring commitments
CREATE OR REPLACE FUNCTION calculate_next_occurrence(
  p_commitment_id TEXT,
  p_last_occurrence TIMESTAMPTZ
)
RETURNS TIMESTAMPTZ AS $$
DECLARE
  v_cadence TEXT;
  v_metadata JSONB;
  v_interval_days INTEGER;
BEGIN
  SELECT expected_cadence, metadata INTO v_cadence, v_metadata
  FROM commitments
  WHERE id = p_commitment_id;

  -- Extract interval from metadata or use defaults
  IF v_metadata->>'interval_days' IS NOT NULL THEN
    v_interval_days := (v_metadata->>'interval_days')::INTEGER;
  ELSIF v_cadence = 'recurring' THEN
    -- Default monthly if not specified
    v_interval_days := 30;
  ELSE
    RETURN NULL;
  END IF;

  RETURN p_last_occurrence + (v_interval_days || ' days')::INTERVAL;
END;
$$ LANGUAGE plpgsql;



-- ============================================

-- Migration: 123_protocol_standardization.sql
/**
 * PROTOCOL / STANDARDIZATION ENGINE
 * 
 * ExecutionOS becomes an operational standard
 */

-- ProtocolSpec: Standardized operational protocol definitions
CREATE TABLE IF NOT EXISTS protocol_specs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  name TEXT NOT NULL,
  version TEXT NOT NULL DEFAULT '1.0',
  category TEXT NOT NULL CHECK (category IN ('finops', 'support', 'compliance', 'revenue', 'operations')),
  description TEXT NOT NULL,
  required_guarantees JSONB DEFAULT '[]', -- Array of guarantee type requirements
  required_commitments JSONB DEFAULT '[]', -- Array of commitment type requirements
  required_verification_strategies_count INTEGER NOT NULL DEFAULT 0,
  required_evidence_types JSONB DEFAULT '[]', -- Array of evidence type requirements
  required_sla_events JSONB DEFAULT '[]', -- Array of SLA event type requirements
  required_audit_fields JSONB DEFAULT '[]', -- Array of audit field requirements
  enforcement_rules_json JSONB DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(name, version)
);

CREATE INDEX IF NOT EXISTS idx_protocol_specs_category ON protocol_specs(category);
CREATE INDEX IF NOT EXISTS idx_protocol_specs_active ON protocol_specs(is_active) WHERE is_active = true;

-- RLS Policies
ALTER TABLE protocol_specs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view active protocol specs"
  ON protocol_specs FOR SELECT
  USING (is_active = true);

CREATE POLICY "System can manage protocol specs"
  ON protocol_specs FOR ALL
  USING (true);

-- Protocol Compliance Reports: Track organization compliance with protocols
CREATE TABLE IF NOT EXISTS protocol_compliance_reports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  protocol_spec_id TEXT NOT NULL REFERENCES protocol_specs(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('compliant', 'partially_compliant', 'not_compliant')),
  missing_items JSONB DEFAULT '[]', -- Array of missing requirement descriptions
  risk_notes JSONB DEFAULT '[]', -- Array of risk notes
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  proof_pack_uri TEXT, -- URI to proof pack
  compliance_score DECIMAL(5, 2) CHECK (compliance_score >= 0 AND compliance_score <= 100),
  details JSONB DEFAULT '{}', -- Detailed compliance breakdown
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, protocol_spec_id)
);

CREATE INDEX IF NOT EXISTS idx_protocol_compliance_org_id ON protocol_compliance_reports(organization_id);
CREATE INDEX IF NOT EXISTS idx_protocol_compliance_status ON protocol_compliance_reports(status);
CREATE INDEX IF NOT EXISTS idx_protocol_compliance_spec_id ON protocol_compliance_reports(protocol_spec_id);

-- RLS Policies
ALTER TABLE protocol_compliance_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view compliance reports"
  ON protocol_compliance_reports FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = protocol_compliance_reports.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage compliance reports"
  ON protocol_compliance_reports FOR ALL
  USING (true);

-- Organization Protocol Enrollments: Track which protocols orgs are enrolled in
CREATE TABLE IF NOT EXISTS organization_protocol_enrollments (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  protocol_spec_id TEXT NOT NULL REFERENCES protocol_specs(id) ON DELETE CASCADE,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  auto_enrolled BOOLEAN NOT NULL DEFAULT false,
  enrollment_config JSONB DEFAULT '{}', -- Configuration for auto-enrollment
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'withdrawn')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, protocol_spec_id)
);

CREATE INDEX IF NOT EXISTS idx_org_protocol_enrollments_org_id ON organization_protocol_enrollments(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_protocol_enrollments_status ON organization_protocol_enrollments(status) WHERE status = 'active';

-- RLS Policies
ALTER TABLE organization_protocol_enrollments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view enrollments"
  ON organization_protocol_enrollments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = organization_protocol_enrollments.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage enrollments"
  ON organization_protocol_enrollments FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = organization_protocol_enrollments.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "System can manage enrollments"
  ON organization_protocol_enrollments FOR ALL
  USING (true);

-- Vendor Modules: Executable assurance packaging for vendors
CREATE TABLE IF NOT EXISTS vendor_modules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain_fingerprint TEXT NOT NULL, -- Hashed domain identifier
  module_category TEXT NOT NULL CHECK (module_category IN ('billing', 'support', 'subscription', 'compliance', 'other')),
  supported_protocols JSONB DEFAULT '[]', -- Array of protocol spec IDs
  playbooks JSONB DEFAULT '[]', -- Array of playbook definitions
  commitments_templates JSONB DEFAULT '[]', -- Array of commitment templates
  followup_templates JSONB DEFAULT '[]', -- Array of follow-up templates
  verification_templates JSONB DEFAULT '[]', -- Array of verification templates
  reliability_tier_requirement TEXT CHECK (reliability_tier_requirement IN ('stable', 'moderate', 'unstable')),
  is_verified BOOLEAN NOT NULL DEFAULT false,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vendor_modules_fingerprint ON vendor_modules(domain_fingerprint);
CREATE INDEX IF NOT EXISTS idx_vendor_modules_category ON vendor_modules(module_category);
CREATE INDEX IF NOT EXISTS idx_vendor_modules_verified ON vendor_modules(is_verified) WHERE is_verified = true;

-- RLS Policies
ALTER TABLE vendor_modules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view verified vendor modules"
  ON vendor_modules FOR SELECT
  USING (is_verified = true);

CREATE POLICY "System can manage vendor modules"
  ON vendor_modules FOR ALL
  USING (true);

-- Protocol Proof Packs: Extended proof packs with protocol compliance
CREATE TABLE IF NOT EXISTS protocol_proof_packs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  protocol_spec_id TEXT NOT NULL REFERENCES protocol_specs(id) ON DELETE CASCADE,
  compliance_report_id TEXT REFERENCES protocol_compliance_reports(id) ON DELETE SET NULL,
  proof_pack_uri TEXT NOT NULL,
  assurance_report_pdf_uri TEXT, -- Generated PDF report
  checklist_results JSONB DEFAULT '{}',
  compliance_evidence_summary JSONB DEFAULT '{}', -- Last 30 days evidence summary
  run_immutability_references JSONB DEFAULT '[]', -- Array of immutable run references
  audit_export_checksum TEXT, -- Checksum of audit export
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_protocol_proof_packs_org_id ON protocol_proof_packs(organization_id);
CREATE INDEX IF NOT EXISTS idx_protocol_proof_packs_spec_id ON protocol_proof_packs(protocol_spec_id);
CREATE INDEX IF NOT EXISTS idx_protocol_proof_packs_generated_at ON protocol_proof_packs(generated_at DESC);

-- RLS Policies
ALTER TABLE protocol_proof_packs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view proof packs"
  ON protocol_proof_packs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = protocol_proof_packs.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage proof packs"
  ON protocol_proof_packs FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_protocol_specs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_protocol_specs_updated_at
  BEFORE UPDATE ON protocol_specs
  FOR EACH ROW
  EXECUTE FUNCTION update_protocol_specs_updated_at();

CREATE TRIGGER update_protocol_compliance_reports_updated_at
  BEFORE UPDATE ON protocol_compliance_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_protocol_specs_updated_at();

CREATE TRIGGER update_org_protocol_enrollments_updated_at
  BEFORE UPDATE ON organization_protocol_enrollments
  FOR EACH ROW
  EXECUTE FUNCTION update_protocol_specs_updated_at();

CREATE TRIGGER update_vendor_modules_updated_at
  BEFORE UPDATE ON vendor_modules
  FOR EACH ROW
  EXECUTE FUNCTION update_protocol_specs_updated_at();

-- Insert default protocol specs
INSERT INTO protocol_specs (name, version, category, description, required_guarantees, required_commitments, required_verification_strategies_count, required_evidence_types, required_sla_events, required_audit_fields) VALUES
('FinOps Protocol', '1.0', 'finops', 'Standardized financial operations assurance protocol', 
 '["invoice_collection", "renewal_control", "waste_prevention"]'::jsonb,
 '["monthly_invoice", "renewal_notification"]'::jsonb,
 3,
 '["invoice", "renewal_decision", "cancellation"]'::jsonb,
 '["RunCompleted", "ManualAssistRequired"]'::jsonb,
 '["vendor", "amount", "date", "action"]'::jsonb),
('Invoice Assurance Protocol', '1.0', 'finops', 'Ensures all invoices are collected and verified',
 '["invoice_collection"]'::jsonb,
 '["monthly_invoice"]'::jsonb,
 1,
 '["invoice"]'::jsonb,
 '["RunCompleted"]'::jsonb,
 '["vendor", "amount", "date"]'::jsonb),
('Renewal Safety Protocol', '1.0', 'finops', 'Ensures no unapproved renewals occur',
 '["renewal_control"]'::jsonb,
 '["renewal_notification"]'::jsonb,
 1,
 '["renewal_decision", "cancellation"]'::jsonb,
 '["RunCompleted"]'::jsonb,
 '["vendor", "amount", "date", "action"]'::jsonb)
ON CONFLICT (name, version) DO NOTHING;



-- ============================================

-- Migration: 124_attestation_enforcement.sql
/**
 * ATTESTATION & ENFORCEMENT LAYER
 * 
 * ExecutionOS outputs become externally verifiable operational truth
 */

-- Attestation Signing Keys: Rotatable keys for signing attestations
CREATE TABLE IF NOT EXISTS attestation_signing_keys (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  key_type TEXT NOT NULL CHECK (key_type IN ('hmac', 'rsa', 'ed25519')),
  public_key TEXT NOT NULL, -- Public key or HMAC key ID
  private_key_encrypted TEXT, -- Encrypted private key (server-side only)
  key_id TEXT NOT NULL UNIQUE, -- Unique key identifier
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rotated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_attestation_keys_org_id ON attestation_signing_keys(organization_id);
CREATE INDEX IF NOT EXISTS idx_attestation_keys_active ON attestation_signing_keys(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_attestation_keys_key_id ON attestation_signing_keys(key_id);

-- RLS Policies
ALTER TABLE attestation_signing_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage signing keys"
  ON attestation_signing_keys FOR ALL
  USING (true);

-- Attestations: Externally verifiable operational truth
CREATE TABLE IF NOT EXISTS attestations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  protocol_id TEXT REFERENCES protocol_specs(id) ON DELETE SET NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'renewal', 'refund', 'ticket', 'commitment', 'guarantee')),
  subject_reference TEXT NOT NULL, -- Reference to the subject (run ID, commitment ID, etc.)
  statement TEXT NOT NULL, -- Human-readable statement
  confidence_level DECIMAL(3, 2) NOT NULL DEFAULT 1.0 CHECK (confidence_level >= 0 AND confidence_level <= 1),
  verification_strategies JSONB DEFAULT '[]', -- Array of verification strategy descriptions
  evidence_hashes JSONB DEFAULT '[]', -- Array of evidence hash references
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  revocable BOOLEAN NOT NULL DEFAULT true,
  revoked_at TIMESTAMPTZ,
  revocation_reason TEXT,
  signature TEXT NOT NULL, -- Cryptographic signature
  signing_key_id TEXT NOT NULL REFERENCES attestation_signing_keys(key_id) ON DELETE RESTRICT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attestations_org_id ON attestations(organization_id);
CREATE INDEX IF NOT EXISTS idx_attestations_subject ON attestations(subject_type, subject_reference);
CREATE INDEX IF NOT EXISTS idx_attestations_protocol ON attestations(protocol_id) WHERE protocol_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_attestations_status ON attestations(revoked_at) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_attestations_expires ON attestations(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_attestations_issued_at ON attestations(issued_at DESC);

-- RLS Policies
ALTER TABLE attestations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view valid attestations"
  ON attestations FOR SELECT
  USING (revoked_at IS NULL AND (expires_at IS NULL OR expires_at > NOW()));

CREATE POLICY "Org members can view their attestations"
  ON attestations FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = attestations.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage attestations"
  ON attestations FOR ALL
  USING (true);

-- Attestation Revocations: Track revocation history
CREATE TABLE IF NOT EXISTS attestation_revocations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revocation_reason TEXT NOT NULL,
  revoked_by_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attestation_revocations_attestation ON attestation_revocations(attestation_id);
CREATE INDEX IF NOT EXISTS idx_attestation_revocations_revoked_at ON attestation_revocations(revoked_at DESC);

-- RLS Policies
ALTER TABLE attestation_revocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view revocations"
  ON attestation_revocations FOR SELECT
  USING (true);

CREATE POLICY "System can manage revocations"
  ON attestation_revocations FOR ALL
  USING (true);

-- Webhook Subscriptions: Counterparties subscribe to operational truth
CREATE TABLE IF NOT EXISTS webhook_subscriptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subscriber_organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL, -- If subscribing to another org
  webhook_url TEXT NOT NULL,
  event_types JSONB NOT NULL DEFAULT '[]', -- Array of event types to subscribe to
  secret TEXT NOT NULL, -- Webhook secret for signing
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_delivery_at TIMESTAMPTZ,
  last_delivery_status TEXT,
  failure_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_subscriptions_org_id ON webhook_subscriptions(organization_id);
CREATE INDEX IF NOT EXISTS idx_webhook_subscriptions_active ON webhook_subscriptions(is_active) WHERE is_active = true;

-- RLS Policies
ALTER TABLE webhook_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view their subscriptions"
  ON webhook_subscriptions FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = webhook_subscriptions.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage subscriptions"
  ON webhook_subscriptions FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = webhook_subscriptions.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "System can manage subscriptions"
  ON webhook_subscriptions FOR ALL
  USING (true);

-- Webhook Deliveries: Track webhook delivery attempts
CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  subscription_id TEXT NOT NULL REFERENCES webhook_subscriptions(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  signature TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'delivered', 'failed', 'retrying')),
  delivered_at TIMESTAMPTZ,
  response_status INTEGER,
  response_body TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_subscription ON webhook_deliveries(subscription_id);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON webhook_deliveries(status) WHERE status IN ('pending', 'retrying');
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_next_retry ON webhook_deliveries(next_retry_at) WHERE next_retry_at IS NOT NULL;

-- RLS Policies
ALTER TABLE webhook_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage deliveries"
  ON webhook_deliveries FOR ALL
  USING (true);

-- Enforcement Confirmations: Machine-readable confirmations for vendors
CREATE TABLE IF NOT EXISTS enforcement_confirmations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  confirmation_type TEXT NOT NULL CHECK (confirmation_type IN (
    'invoice_received_confirmed',
    'renewal_cancelled_confirmed',
    'refund_acknowledged',
    'ticket_received_confirmed',
    'commitment_fulfilled_confirmed',
    'guarantee_maintained_confirmed'
  )),
  vendor_domain TEXT,
  structured_data JSONB DEFAULT '{}', -- Machine-readable confirmation data
  delivered_via TEXT CHECK (delivered_via IN ('webhook', 'email', 'portal')),
  delivered_at TIMESTAMPTZ,
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enforcement_confirmations_org_id ON enforcement_confirmations(organization_id);
CREATE INDEX IF NOT EXISTS idx_enforcement_confirmations_attestation ON enforcement_confirmations(attestation_id);
CREATE INDEX IF NOT EXISTS idx_enforcement_confirmations_type ON enforcement_confirmations(confirmation_type);

-- RLS Policies
ALTER TABLE enforcement_confirmations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage confirmations"
  ON enforcement_confirmations FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_webhook_subscriptions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_webhook_subscriptions_updated_at
  BEFORE UPDATE ON webhook_subscriptions
  FOR EACH ROW
  EXECUTE FUNCTION update_webhook_subscriptions_updated_at();

-- Function: Check if attestation is valid
CREATE OR REPLACE FUNCTION is_attestation_valid(p_attestation_id TEXT)
RETURNS BOOLEAN AS $$
DECLARE
  v_attestation RECORD;
BEGIN
  SELECT * INTO v_attestation
  FROM attestations
  WHERE id = p_attestation_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Check if revoked
  IF v_attestation.revoked_at IS NOT NULL THEN
    RETURN false;
  END IF;

  -- Check if expired
  IF v_attestation.expires_at IS NOT NULL AND v_attestation.expires_at < NOW() THEN
    RETURN false;
  END IF;

  RETURN true;
END;
$$ LANGUAGE plpgsql;



-- ============================================

-- Migration: 125_reliance_layer.sql
/**
 * RELIANCE LAYER
 * 
 * External systems can require ExecutionOS attestations before accepting operational state changes
 */

-- Assertion Policies: Define when attestations are required
CREATE TABLE IF NOT EXISTS assertion_policies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  policy_type TEXT NOT NULL CHECK (policy_type IN ('inbound', 'outbound')),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'renewal', 'refund', 'ticket', 'commitment', 'guarantee')),
  requirement TEXT NOT NULL CHECK (requirement IN ('must_have_valid_attestation', 'must_have_recent_attestation', 'must_be_protocol_compliant')),
  validity_window_seconds INTEGER, -- For must_have_recent_attestation
  enforcement_mode TEXT NOT NULL DEFAULT 'block' CHECK (enforcement_mode IN ('block', 'warn', 'observe')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assertion_policies_org_id ON assertion_policies(organization_id);
CREATE INDEX IF NOT EXISTS idx_assertion_policies_active ON assertion_policies(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_assertion_policies_subject ON assertion_policies(subject_type, policy_type);

-- RLS Policies
ALTER TABLE assertion_policies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view policies"
  ON assertion_policies FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = assertion_policies.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage policies"
  ON assertion_policies FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = assertion_policies.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "System can manage policies"
  ON assertion_policies FOR ALL
  USING (true);

-- Reliance Tokens: Track issued tokens (for revocation)
CREATE TABLE IF NOT EXISTS reliance_tokens (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  audience TEXT NOT NULL, -- Vendor/system name
  token_hash TEXT NOT NULL UNIQUE, -- Hash of JWT token
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_tokens_org_id ON reliance_tokens(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_tokens_attestation ON reliance_tokens(attestation_id);
CREATE INDEX IF NOT EXISTS idx_reliance_tokens_hash ON reliance_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_reliance_tokens_expires ON reliance_tokens(expires_at) WHERE revoked_at IS NULL;

-- RLS Policies
ALTER TABLE reliance_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage tokens"
  ON reliance_tokens FOR ALL
  USING (true);

-- Reliance Challenges: Track challenges from external systems
CREATE TABLE IF NOT EXISTS reliance_challenges (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  challenger_system TEXT NOT NULL, -- Name of challenging system
  challenge_type TEXT NOT NULL CHECK (challenge_type IN ('prove_invoice', 'prove_renewal', 'prove_refund', 'prove_ticket', 'prove_commitment', 'prove_guarantee')),
  challenge_query JSONB NOT NULL, -- Query parameters (e.g., {"month": "2024-05", "vendor": "example.com"})
  attestation_id TEXT REFERENCES attestations(id) ON DELETE SET NULL,
  response_status TEXT CHECK (response_status IN ('found', 'not_found', 'expired', 'revoked')),
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_challenges_org_id ON reliance_challenges(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_challenges_status ON reliance_challenges(response_status) WHERE response_status IS NULL;

-- RLS Policies
ALTER TABLE reliance_challenges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage challenges"
  ON reliance_challenges FOR ALL
  USING (true);

-- Dependency Contracts: Systems declare their requirements
CREATE TABLE IF NOT EXISTS dependency_contracts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  required_attestation_types JSONB NOT NULL DEFAULT '[]', -- Array of subject types
  protocol_minimum_version TEXT, -- Minimum protocol version required
  revocation_handling_mode TEXT NOT NULL DEFAULT 'revert' CHECK (revocation_handling_mode IN ('revert', 'notify', 'ignore')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, system_name)
);

CREATE INDEX IF NOT EXISTS idx_dependency_contracts_org_id ON dependency_contracts(organization_id);
CREATE INDEX IF NOT EXISTS idx_dependency_contracts_active ON dependency_contracts(is_active) WHERE is_active = true;

-- RLS Policies
ALTER TABLE dependency_contracts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view contracts"
  ON dependency_contracts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = dependency_contracts.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Org admins can manage contracts"
  ON dependency_contracts FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = dependency_contracts.organization_id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

CREATE POLICY "System can manage contracts"
  ON dependency_contracts FOR ALL
  USING (true);

-- Reliance Policy Checks: Track policy enforcement checks
CREATE TABLE IF NOT EXISTS reliance_policy_checks (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  policy_id TEXT NOT NULL REFERENCES assertion_policies(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_reference TEXT NOT NULL,
  check_result TEXT NOT NULL CHECK (check_result IN ('passed', 'failed', 'warned')),
  attestation_id TEXT REFERENCES attestations(id) ON DELETE SET NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_policy_checks_org_id ON reliance_policy_checks(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_policy_checks_subject ON reliance_policy_checks(subject_type, subject_reference);
CREATE INDEX IF NOT EXISTS idx_reliance_policy_checks_result ON reliance_policy_checks(check_result);

-- RLS Policies
ALTER TABLE reliance_policy_checks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage policy checks"
  ON reliance_policy_checks FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_assertion_policies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_assertion_policies_updated_at
  BEFORE UPDATE ON assertion_policies
  FOR EACH ROW
  EXECUTE FUNCTION update_assertion_policies_updated_at();

CREATE TRIGGER update_dependency_contracts_updated_at
  BEFORE UPDATE ON dependency_contracts
  FOR EACH ROW
  EXECUTE FUNCTION update_assertion_policies_updated_at();



-- ============================================

-- Migration: 126_ecosystem_conversion.sql
/**
 * ECOSYSTEM CONVERSION LAYER
 * 
 * Make third parties financially and operationally safer when depending on ExecutionOS attestations
 */

-- Counterparty Risk Profiles: Track risk reduction for counterparties
CREATE TABLE IF NOT EXISTS counterparty_risk_profiles (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL UNIQUE,
  historical_attestation_accuracy DECIMAL(5, 2) NOT NULL DEFAULT 100.0 CHECK (historical_attestation_accuracy >= 0 AND historical_attestation_accuracy <= 100),
  reversal_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.0 CHECK (reversal_rate >= 0 AND reversal_rate <= 100),
  incident_correlation_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.0 CHECK (incident_correlation_rate >= 0 AND incident_correlation_rate <= 100),
  reliability_tier TEXT NOT NULL DEFAULT 'unknown' CHECK (reliability_tier IN ('trusted', 'normal', 'unknown')),
  total_attestations_accepted INTEGER NOT NULL DEFAULT 0,
  successful_attestations INTEGER NOT NULL DEFAULT 0,
  reversed_attestations INTEGER NOT NULL DEFAULT 0,
  incidents_correlated INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_counterparty_risk_profiles_system_name ON counterparty_risk_profiles(system_name);
CREATE INDEX IF NOT EXISTS idx_counterparty_risk_profiles_tier ON counterparty_risk_profiles(reliability_tier);

-- RLS Policies
ALTER TABLE counterparty_risk_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view risk profiles"
  ON counterparty_risk_profiles FOR SELECT
  USING (true);

CREATE POLICY "System can manage risk profiles"
  ON counterparty_risk_profiles FOR ALL
  USING (true);

-- Conditional Decisions: Track vendor conditional acceptance decisions
CREATE TABLE IF NOT EXISTS conditional_decisions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  action_type TEXT NOT NULL,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  organization_fingerprint TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approve', 'review', 'reject')),
  confidence DECIMAL(3, 2) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  recommended_handling TEXT,
  risk_reduction_percentage DECIMAL(5, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conditional_decisions_org_id ON conditional_decisions(organization_id);
CREATE INDEX IF NOT EXISTS idx_conditional_decisions_system ON conditional_decisions(system_name);
CREATE INDEX IF NOT EXISTS idx_conditional_decisions_attestation ON conditional_decisions(attestation_id);

-- RLS Policies
ALTER TABLE conditional_decisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage decisions"
  ON conditional_decisions FOR ALL
  USING (true);

-- Remediation Flows: Track remediation workflows for failed verified actions
CREATE TABLE IF NOT EXISTS remediation_flows (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  counterparty_system TEXT NOT NULL,
  contradiction_detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  contradiction_reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'detected' CHECK (status IN ('detected', 'notified', 'correcting', 'corrected', 'failed')),
  corrected_attestation_id TEXT REFERENCES attestations(id) ON DELETE SET NULL,
  reversal_steps JSONB DEFAULT '[]',
  notified_at TIMESTAMPTZ,
  corrected_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_remediation_flows_org_id ON remediation_flows(organization_id);
CREATE INDEX IF NOT EXISTS idx_remediation_flows_status ON remediation_flows(status) WHERE status IN ('detected', 'notified', 'correcting');
CREATE INDEX IF NOT EXISTS idx_remediation_flows_attestation ON remediation_flows(attestation_id);

-- RLS Policies
ALTER TABLE remediation_flows ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage remediation flows"
  ON remediation_flows FOR ALL
  USING (true);

-- Organization Trust Tiers: Track organization reliability scores
CREATE TABLE IF NOT EXISTS organization_trust_tiers (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE UNIQUE,
  reliability_score DECIMAL(5, 2) NOT NULL DEFAULT 50.0 CHECK (reliability_score >= 0 AND reliability_score <= 100),
  trust_tier TEXT NOT NULL DEFAULT 'unknown' CHECK (trust_tier IN ('trusted', 'normal', 'unknown', 'flagged')),
  revoked_attestations_count INTEGER NOT NULL DEFAULT 0,
  successful_guarantees_count INTEGER NOT NULL DEFAULT 0,
  remediation_speed_hours DECIMAL(10, 2), -- Average hours to resolve remediation
  policy_compliance_score DECIMAL(5, 2) NOT NULL DEFAULT 100.0 CHECK (policy_compliance_score >= 0 AND policy_compliance_score <= 100),
  total_attestations INTEGER NOT NULL DEFAULT 0,
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_trust_tiers_org_id ON organization_trust_tiers(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_trust_tiers_tier ON organization_trust_tiers(trust_tier);
CREATE INDEX IF NOT EXISTS idx_org_trust_tiers_score ON organization_trust_tiers(reliability_score DESC);

-- RLS Policies
ALTER TABLE organization_trust_tiers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view trust tiers"
  ON organization_trust_tiers FOR SELECT
  USING (true);

CREATE POLICY "System can manage trust tiers"
  ON organization_trust_tiers FOR ALL
  USING (true);

-- Attestation Outcomes: Track outcomes of accepted attestations
CREATE TABLE IF NOT EXISTS attestation_outcomes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  counterparty_system TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  outcome TEXT CHECK (outcome IN ('successful', 'reversed', 'incident_correlated')),
  outcome_recorded_at TIMESTAMPTZ,
  remediation_flow_id TEXT REFERENCES remediation_flows(id) ON DELETE SET NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attestation_outcomes_attestation ON attestation_outcomes(attestation_id);
CREATE INDEX IF NOT EXISTS idx_attestation_outcomes_system ON attestation_outcomes(counterparty_system);
CREATE INDEX IF NOT EXISTS idx_attestation_outcomes_outcome ON attestation_outcomes(outcome);

-- RLS Policies
ALTER TABLE attestation_outcomes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System can manage outcomes"
  ON attestation_outcomes FOR ALL
  USING (true);

-- Triggers
CREATE OR REPLACE FUNCTION update_counterparty_risk_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_counterparty_risk_profiles_updated_at
  BEFORE UPDATE ON counterparty_risk_profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_risk_profiles_updated_at();

CREATE TRIGGER update_remediation_flows_updated_at
  BEFORE UPDATE ON remediation_flows
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_risk_profiles_updated_at();

CREATE TRIGGER update_org_trust_tiers_updated_at
  BEFORE UPDATE ON organization_trust_tiers
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_risk_profiles_updated_at();



-- ============================================

-- Migration: 127_dependency_propagation.sql
/**
 * DEPENDENCY PROPAGATION LAYER
 *
 * Make software systems safer, faster, cheaper when they require ExecutionOS verification.
 */

-- Verified Workflows: Systems declare workflows that REQUIRE verification
CREATE TABLE IF NOT EXISTS verified_workflows (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  required_attestation_types TEXT[] NOT NULL DEFAULT '{}',
  minimum_trust_tier TEXT NOT NULL DEFAULT 'unknown' CHECK (minimum_trust_tier IN ('trusted', 'normal', 'unknown')),
  behavior_without_verification TEXT NOT NULL DEFAULT 'manual_review' CHECK (behavior_without_verification IN ('manual_review', 'delay', 'reject')),
  industry_mode TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_verified_workflows_system ON verified_workflows(system_name);
CREATE INDEX IF NOT EXISTS idx_verified_workflows_workflow ON verified_workflows(system_name, workflow_name);

ALTER TABLE verified_workflows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view verified workflows" ON verified_workflows FOR SELECT USING (true);
CREATE POLICY "System can manage verified workflows" ON verified_workflows FOR ALL USING (true);

-- Fallback cost metrics: Historical data for cost simulation
CREATE TABLE IF NOT EXISTS fallback_cost_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  expected_manual_handling_minutes DECIMAL(10, 2) NOT NULL DEFAULT 0,
  historical_dispute_probability DECIMAL(5, 4) NOT NULL DEFAULT 0,
  operational_delay_hours DECIMAL(10, 2) NOT NULL DEFAULT 0,
  error_likelihood DECIMAL(5, 4) NOT NULL DEFAULT 0,
  sample_count INTEGER NOT NULL DEFAULT 0,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_fallback_cost_metrics_lookup ON fallback_cost_metrics(system_name, workflow_name);

ALTER TABLE fallback_cost_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view fallback cost metrics" ON fallback_cost_metrics FOR SELECT USING (true);
CREATE POLICY "System can manage fallback cost metrics" ON fallback_cost_metrics FOR ALL USING (true);

-- Reliance chains: Downstream propagation of verification
CREATE TABLE IF NOT EXISTS reliance_chains (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  root_attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  chain_depth INTEGER NOT NULL DEFAULT 1 CHECK (chain_depth >= 1),
  upstream_verification_proof JSONB NOT NULL DEFAULT '{}',
  inherited_confidence DECIMAL(3, 2) NOT NULL CHECK (inherited_confidence >= 0 AND inherited_confidence <= 1),
  downstream_system TEXT NOT NULL,
  downstream_workflow TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_chains_root ON reliance_chains(root_attestation_id);
CREATE INDEX IF NOT EXISTS idx_reliance_chains_downstream ON reliance_chains(downstream_system);

ALTER TABLE reliance_chains ENABLE ROW LEVEL SECURITY;
CREATE POLICY "System can manage reliance chains" ON reliance_chains FOR ALL USING (true);

-- Attestation reliance counts: For network trust boost (multiple systems relying on same attestation)
CREATE TABLE IF NOT EXISTS attestation_reliance_counts (
  attestation_id TEXT NOT NULL REFERENCES attestations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  workflow_name TEXT,
  relied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (attestation_id, system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_attestation_reliance_counts_attestation ON attestation_reliance_counts(attestation_id);

-- Industry modes: Vertical-specific verification standards
CREATE TABLE IF NOT EXISTS industry_modes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  mode_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  required_guarantees TEXT[] NOT NULL DEFAULT '{}',
  acceptable_risk_threshold DECIMAL(5, 2) NOT NULL DEFAULT 10.0,
  required_attestation_types TEXT[] NOT NULL DEFAULT '{}',
  config_json JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_industry_modes_key ON industry_modes(mode_key);

ALTER TABLE industry_modes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view industry modes" ON industry_modes FOR SELECT USING (true);
CREATE POLICY "System can manage industry modes" ON industry_modes FOR ALL USING (true);

-- Default industry modes
INSERT INTO industry_modes (mode_key, name, required_guarantees, acceptable_risk_threshold, required_attestation_types, config_json)
VALUES
  ('accounting_mode', 'Accounting & Finance', ARRAY['invoice_collection', 'audit_trail'], 5.0, ARRAY['invoice', 'commitment'], '{"audit_retention_days": 2555}'::jsonb),
  ('procurement_mode', 'Procurement', ARRAY['invoice_collection', 'vendor_commitment'], 10.0, ARRAY['invoice', 'commitment', 'renewal'], '{}'::jsonb),
  ('subscription_mode', 'Subscriptions', ARRAY['renewal_control', 'waste_prevention'], 10.0, ARRAY['renewal', 'guarantee'], '{}'::jsonb),
  ('compliance_mode', 'Compliance', ARRAY['audit_trail', 'evidence_retention'], 2.0, ARRAY['commitment', 'guarantee'], '{"evidence_required": true}'::jsonb)
ON CONFLICT (mode_key) DO NOTHING;

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_dependency_propagation_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_verified_workflows_updated_at
  BEFORE UPDATE ON verified_workflows
  FOR EACH ROW EXECUTE FUNCTION update_dependency_propagation_updated_at();

CREATE TRIGGER update_industry_modes_updated_at
  BEFORE UPDATE ON industry_modes
  FOR EACH ROW EXECUTE FUNCTION update_dependency_propagation_updated_at();



-- ============================================

-- Migration: 128_autonomous_operator_core.sql
/**
 * AUTONOMOUS OPERATOR CORE
 * Responsibility Loop: Responsibility → Attempts → Verification → Monitoring → Recovery → Maintained Reality
 * A run ending does NOT end responsibility.
 */

-- ========== LAYER 1 — ACCESS ENGINE ==========
-- Domain-aware authentication; never hardcode login flows.

CREATE TABLE IF NOT EXISTS domain_access_profiles (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  login_methods_seen TEXT[] NOT NULL DEFAULT '{}',
  known_entry_points TEXT[] NOT NULL DEFAULT '{}',
  session_validity_pattern JSONB DEFAULT '{}',
  mfa_types_seen TEXT[] NOT NULL DEFAULT '{}',
  last_success_strategy_id TEXT,
  failure_patterns JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_domain_access_profiles_user_domain ON domain_access_profiles(user_id, domain);

CREATE TABLE IF NOT EXISTS session_vaults (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  encrypted_cookies BYTEA,
  local_storage_snapshot BYTEA,
  fingerprint TEXT NOT NULL,
  last_validated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expiry_estimate TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_session_vaults_user_domain ON session_vaults(user_id, domain);

CREATE TABLE IF NOT EXISTS login_strategies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain_access_profile_id TEXT NOT NULL REFERENCES domain_access_profiles(id) ON DELETE CASCADE,
  strategy_type TEXT NOT NULL CHECK (strategy_type IN ('password', 'magic_link', 'otp', 'oauth', 'recovery', 'step_up')),
  steps JSONB NOT NULL DEFAULT '[]',
  success_rate DECIMAL(5, 4) NOT NULL DEFAULT 0,
  last_used TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_strategies_profile ON login_strategies(domain_access_profile_id);

CREATE TABLE IF NOT EXISTS challenge_resolver_state (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL,
  challenge_type TEXT NOT NULL CHECK (challenge_type IN ('email_code', 'sms_otp', 'authenticator', 'confirmation_prompt', 'captcha', 'unusual_activity')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolving', 'resolved', 'human_input_required', 'failed')),
  minimal_input_hint TEXT,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_challenge_resolver_run ON challenge_resolver_state(run_id);

-- ========== LAYER 2 — ACTION ENGINE ==========
-- Multi-path execution; semantic targeting (no fixed selectors).

CREATE TABLE IF NOT EXISTS action_plans (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL,
  goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE SET NULL,
  goal TEXT NOT NULL,
  expected_state_change JSONB NOT NULL DEFAULT '{}',
  reversible BOOLEAN NOT NULL DEFAULT false,
  strategies JSONB NOT NULL DEFAULT '[]',
  verification_methods JSONB NOT NULL DEFAULT '[]',
  fallback_tree JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_action_plans_run ON action_plans(run_id);
CREATE INDEX IF NOT EXISTS idx_action_plans_responsibility ON action_plans(responsibility_id);

CREATE TABLE IF NOT EXISTS element_targets (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain TEXT NOT NULL,
  visual_label TEXT,
  surrounding_text TEXT,
  relative_position JSONB,
  historical_match TEXT,
  role_prediction TEXT,
  ranking_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_element_targets_domain ON element_targets(domain);

-- ========== LAYER 3 — VERIFICATION ENGINE ==========
-- (verification_reports and verification_sources created after persistent_cases)

-- ========== LAYER 4 — RECOVERY ENGINE ==========
-- Persistent case until real-world state is confirmed; retry ladder.

CREATE TABLE IF NOT EXISTS persistent_cases (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE CASCADE,
  goal_id UUID REFERENCES goals(id) ON DELETE SET NULL,
  run_id UUID,
  target_state JSONB NOT NULL DEFAULT '{}',
  current_state JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'attempting', 'verifying', 'maintained', 'escalated', 'closed')),
  next_retry_at TIMESTAMPTZ,
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0,
  last_attempt_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_persistent_cases_responsibility ON persistent_cases(responsibility_id);
CREATE INDEX IF NOT EXISTS idx_persistent_cases_goal ON persistent_cases(goal_id);
CREATE INDEX IF NOT EXISTS idx_persistent_cases_next_retry ON persistent_cases(next_retry_at) WHERE status IN ('open', 'attempting');

CREATE TABLE IF NOT EXISTS case_attempts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  persistent_case_id TEXT NOT NULL REFERENCES persistent_cases(id) ON DELETE CASCADE,
  run_id UUID,
  strategy_used TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('progress', 'no_progress', 'blocked', 'error')),
  details JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_attempts_case ON case_attempts(persistent_case_id);

CREATE TABLE IF NOT EXISTS case_escalations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  persistent_case_id TEXT NOT NULL REFERENCES persistent_cases(id) ON DELETE CASCADE,
  escalation_type TEXT NOT NULL CHECK (escalation_type IN ('retry_immediate', 'retry_delayed', 'alternate_path', 'support_contact', 'scheduled_recheck', 'future_event_verification')),
  scheduled_at TIMESTAMPTZ NOT NULL,
  executed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_escalations_case ON case_escalations(persistent_case_id);

-- Verification reports (after persistent_cases exists)
CREATE TABLE IF NOT EXISTS verification_reports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  run_id UUID NOT NULL,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE SET NULL,
  persistent_case_id TEXT REFERENCES persistent_cases(id) ON DELETE SET NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('confirmed', 'uncertain', 'disputed')),
  sources_agreed INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_verification_reports_run ON verification_reports(run_id);
CREATE INDEX IF NOT EXISTS idx_verification_reports_case ON verification_reports(persistent_case_id);

CREATE TABLE IF NOT EXISTS verification_sources (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  verification_report_id TEXT NOT NULL REFERENCES verification_reports(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('interface_state', 'confirmation_message', 'email_received', 'future_state_check', 'counterparty_ack', 'document_proof')),
  value JSONB NOT NULL DEFAULT '{}',
  agrees BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_verification_sources_report ON verification_sources(verification_report_id);

-- ========== RE-VERIFICATION (REALITY MAINTENANCE) ==========
-- After success: schedule periodic re-verification; if state reverts → reopen case.

CREATE TABLE IF NOT EXISTS re_verification_schedules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  persistent_case_id TEXT NOT NULL REFERENCES persistent_cases(id) ON DELETE CASCADE,
  responsibility_id UUID REFERENCES responsibilities(id) ON DELETE CASCADE,
  next_check_at TIMESTAMPTZ NOT NULL,
  check_reason TEXT NOT NULL,
  last_checked_at TIMESTAMPTZ,
  state_reverted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_re_verification_next_check ON re_verification_schedules(next_check_at) WHERE state_reverted = false;

-- RLS
ALTER TABLE domain_access_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_vaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE login_strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_resolver_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE action_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE element_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE persistent_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE re_verification_schedules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users own domain access profiles" ON domain_access_profiles FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users own session vaults" ON session_vaults FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users own login strategies via profile" ON login_strategies FOR ALL USING (
  EXISTS (SELECT 1 FROM domain_access_profiles d WHERE d.id = domain_access_profile_id AND d.user_id = auth.uid())
);
CREATE POLICY "System challenge resolver" ON challenge_resolver_state FOR ALL USING (true);
CREATE POLICY "System action plans" ON action_plans FOR ALL USING (true);
CREATE POLICY "System element targets" ON element_targets FOR ALL USING (true);
CREATE POLICY "System verification reports" ON verification_reports FOR ALL USING (true);
CREATE POLICY "System verification sources" ON verification_sources FOR ALL USING (true);
CREATE POLICY "Users own persistent cases via responsibility" ON persistent_cases FOR ALL USING (
  responsibility_id IS NULL OR EXISTS (SELECT 1 FROM responsibilities r WHERE r.id = responsibility_id AND r.user_id = auth.uid())
);
CREATE POLICY "System case attempts" ON case_attempts FOR ALL USING (true);
CREATE POLICY "System case escalations" ON case_escalations FOR ALL USING (true);
CREATE POLICY "System re-verification" ON re_verification_schedules FOR ALL USING (true);

-- Trigger
CREATE OR REPLACE FUNCTION update_autonomous_operator_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_domain_access_profiles_updated_at
  BEFORE UPDATE ON domain_access_profiles FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_session_vaults_updated_at
  BEFORE UPDATE ON session_vaults FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_login_strategies_updated_at
  BEFORE UPDATE ON login_strategies FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_challenge_resolver_state_updated_at
  BEFORE UPDATE ON challenge_resolver_state FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_action_plans_updated_at
  BEFORE UPDATE ON action_plans FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_persistent_cases_updated_at
  BEFORE UPDATE ON persistent_cases FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_re_verification_schedules_updated_at
  BEFORE UPDATE ON re_verification_schedules FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 129_operator_core_perfection.sql
/**
 * OPERATOR CORE PERFECTION PASS
 * Verification independence classes, auth families, progress signals.
 */

-- Verification: independence class per source
ALTER TABLE verification_sources
  ADD COLUMN IF NOT EXISTS independence_class TEXT
  CHECK (independence_class IN (
    'ui_state', 'out_of_band_message', 'artifact', 'counterparty_ack', 'time_delayed_recheck', 'payment_ledger'
  ));

CREATE INDEX IF NOT EXISTS idx_verification_sources_independence ON verification_sources(independence_class);

-- Domain access: auth family and related domains (SSO + subdomains)
ALTER TABLE domain_access_profiles
  ADD COLUMN IF NOT EXISTS auth_family_key TEXT,
  ADD COLUMN IF NOT EXISTS related_domains TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_domain_access_profiles_auth_family ON domain_access_profiles(auth_family_key);

-- Action plans: progress signals for strategy switching
ALTER TABLE action_plans
  ADD COLUMN IF NOT EXISTS progress_signals JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS max_hops INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS persistent_case_id TEXT REFERENCES persistent_cases(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_action_plans_persistent_case ON action_plans(persistent_case_id);

-- Case retry runs: link execution to case (goal metadata already can hold source)
-- persistent_cases already has goal_id/run_id; we create new goal+run per retry with metadata source='case_retry'
-- No new table; use goals.metadata->>'source' = 'case_retry' and metadata->>'persistentCaseId'

-- Re-verification: track if browser action needed
ALTER TABLE re_verification_schedules
  ADD COLUMN IF NOT EXISTS requires_browser_action BOOLEAN NOT NULL DEFAULT false;



-- ============================================

-- Migration: 130_operator_learning_brain.sql
-- OPERATOR LEARNING BRAIN
-- Skills from verified runs: reusable strategy bundles per goalType + authFamilyKey/domain.
-- No secrets; redacted + policy-safe only.

-- operator_skills: reusable strategy bundle per scope/authFamilyKey/goalType
CREATE TABLE IF NOT EXISTS operator_skills (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  scope TEXT NOT NULL CHECK (scope IN ('user', 'org', 'global')),
  auth_family_key TEXT NOT NULL,
  domain_fingerprint TEXT NOT NULL DEFAULT '', -- hashed or normalized; empty for global
  goal_type TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'shadow', 'disabled', 'degraded')),
  reliability_score DECIMAL(3, 2) NOT NULL DEFAULT 0 CHECK (reliability_score >= 0 AND reliability_score <= 1),
  sample_size INTEGER NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  skill_json JSONB NOT NULL DEFAULT '{}',
  previous_skill_json JSONB,
  previous_version INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_skills_lookup ON operator_skills(scope, auth_family_key, goal_type) WHERE status IN ('active', 'shadow');
CREATE INDEX IF NOT EXISTS idx_operator_skills_user ON operator_skills(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_operator_skills_reliability ON operator_skills(reliability_score DESC) WHERE status = 'active';

-- skill_runs: outcome per run using a skill
CREATE TABLE IF NOT EXISTS skill_runs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  skill_id TEXT NOT NULL REFERENCES operator_skills(id) ON DELETE CASCADE,
  run_id UUID NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('success', 'failed', 'blocked')),
  used_fallback BOOLEAN NOT NULL DEFAULT false,
  verify_class_count INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER,
  error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skill_runs_skill ON skill_runs(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_runs_created ON skill_runs(skill_id, created_at DESC);

-- skill_regressions: detected regression + rollback
CREATE TABLE IF NOT EXISTS skill_regressions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  skill_id TEXT NOT NULL REFERENCES operator_skills(id) ON DELETE CASCADE,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reason TEXT NOT NULL,
  rollback_to_version INTEGER,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skill_regressions_skill ON skill_regressions(skill_id);

-- Case feedback: mark when learning was applied (skill improved from this case)
ALTER TABLE persistent_cases ADD COLUMN IF NOT EXISTS skill_improved BOOLEAN NOT NULL DEFAULT false;

-- RLS
ALTER TABLE operator_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE skill_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE skill_regressions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users see own and global skills" ON operator_skills FOR SELECT USING (
  scope = 'global' OR user_id = auth.uid()
);
CREATE POLICY "Users manage own skills" ON operator_skills FOR ALL USING (user_id = auth.uid());
CREATE POLICY "System skill_runs" ON skill_runs FOR ALL USING (true);
CREATE POLICY "System skill_regressions" ON skill_regressions FOR ALL USING (true);

-- Trigger
CREATE TRIGGER update_operator_skills_updated_at
  BEFORE UPDATE ON operator_skills FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 131_zero_touch_identity_access.sql
-- ZERO-TOUCH IDENTITY & ACCESS CONTINUITY LAYER
-- Persistent delegated presence: ExecutionOS behaves like a trusted operator device.

-- ========== PART 1: IDENTITY PRESENCE MODEL ==========
CREATE TABLE IF NOT EXISTS identity_presences (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  auth_family_key TEXT NOT NULL,
  primary_domain TEXT NOT NULL,
  trust_level TEXT NOT NULL DEFAULT 'new' CHECK (trust_level IN ('new', 'warming', 'trusted', 'critical')),
  last_validated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_challenge_at TIMESTAMPTZ,
  continuity_score DECIMAL(3, 2) NOT NULL DEFAULT 0 CHECK (continuity_score >= 0 AND continuity_score <= 1),
  expected_reauth_window_hours INTEGER,
  risk_state TEXT NOT NULL DEFAULT 'healthy' CHECK (risk_state IN ('healthy', 'aging', 'fragile', 'broken')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, auth_family_key, primary_domain)
);

CREATE INDEX IF NOT EXISTS idx_identity_presences_user_family ON identity_presences(user_id, auth_family_key);
CREATE INDEX IF NOT EXISTS idx_identity_presences_risk_state ON identity_presences(risk_state) WHERE risk_state IN ('aging', 'fragile', 'broken');
CREATE INDEX IF NOT EXISTS idx_identity_presences_continuity ON identity_presences(continuity_score DESC) WHERE trust_level IN ('trusted', 'critical');

-- ========== PART 3: TRUSTED DEVICE MEMORY ==========
CREATE TABLE IF NOT EXISTS device_fingerprints (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  presence_id TEXT NOT NULL REFERENCES identity_presences(id) ON DELETE CASCADE,
  fingerprint_hash TEXT NOT NULL,
  accepted_by_service BOOLEAN NOT NULL DEFAULT false,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  challenge_rate DECIMAL(3, 2) NOT NULL DEFAULT 0 CHECK (challenge_rate >= 0 AND challenge_rate <= 1),
  trust_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (trust_score >= 0 AND trust_score <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_device_fingerprints_presence ON device_fingerprints(presence_id);
CREATE INDEX IF NOT EXISTS idx_device_fingerprints_trust ON device_fingerprints(trust_score DESC) WHERE accepted_by_service = true;

-- ========== PART 4: MFA AUTOMATION FRAMEWORK ==========
-- Extend challenge_resolver_state (already exists in 128)
ALTER TABLE challenge_resolver_state
  ADD COLUMN IF NOT EXISTS challenge_type_extended TEXT CHECK (challenge_type_extended IN ('totp', 'email_code', 'push_approval', 'security_question', 'captcha_visual', 'captcha_interactive'));

-- Store encrypted delegated authenticators (short-lived tokens only)
CREATE TABLE IF NOT EXISTS delegated_authenticators (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  presence_id TEXT NOT NULL REFERENCES identity_presences(id) ON DELETE CASCADE,
  challenge_type TEXT NOT NULL CHECK (challenge_type IN ('totp', 'email_code', 'push_approval', 'security_question')),
  encrypted_token BYTEA NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delegated_authenticators_presence ON delegated_authenticators(presence_id);
CREATE INDEX IF NOT EXISTS idx_delegated_authenticators_expires ON delegated_authenticators(expires_at) WHERE used_at IS NULL;

-- ========== PART 5: CAPTCHA AVOIDANCE INTELLIGENCE ==========
CREATE TABLE IF NOT EXISTS challenge_patterns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  domain TEXT NOT NULL,
  action TEXT NOT NULL,
  challenge_frequency DECIMAL(3, 2) NOT NULL DEFAULT 0 CHECK (challenge_frequency >= 0 AND challenge_frequency <= 1),
  trigger_signals JSONB DEFAULT '{}',
  last_triggered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(domain, action)
);

CREATE INDEX IF NOT EXISTS idx_challenge_patterns_domain ON challenge_patterns(domain);
CREATE INDEX IF NOT EXISTS idx_challenge_patterns_frequency ON challenge_patterns(challenge_frequency DESC) WHERE challenge_frequency > 0.3;

-- ========== PART 2: SESSION RENEWAL SCHEDULES ==========
CREATE TABLE IF NOT EXISTS session_renewal_schedules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  presence_id TEXT NOT NULL REFERENCES identity_presences(id) ON DELETE CASCADE,
  next_renewal_at TIMESTAMPTZ NOT NULL,
  renewal_window_start TIMESTAMPTZ NOT NULL,
  renewal_window_end TIMESTAMPTZ NOT NULL,
  last_renewed_at TIMESTAMPTZ,
  renewal_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_session_renewal_schedules_next ON session_renewal_schedules(next_renewal_at) WHERE next_renewal_at > NOW();
CREATE INDEX IF NOT EXISTS idx_session_renewal_schedules_presence ON session_renewal_schedules(presence_id);

-- ========== PART 7: RECOVERY ESCALATION TRACKING ==========
CREATE TABLE IF NOT EXISTS access_recovery_attempts (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  presence_id TEXT NOT NULL REFERENCES identity_presences(id) ON DELETE CASCADE,
  escalation_level INTEGER NOT NULL DEFAULT 1 CHECK (escalation_level >= 1 AND escalation_level <= 5),
  attempt_type TEXT NOT NULL CHECK (attempt_type IN ('silent_renewal', 'alternate_entry', 'delayed_retry', 'user_notify', 'guided_reconnect')),
  succeeded BOOLEAN,
  error_code TEXT,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_access_recovery_presence ON access_recovery_attempts(presence_id);
CREATE INDEX IF NOT EXISTS idx_access_recovery_escalation ON access_recovery_attempts(presence_id, escalation_level) WHERE succeeded IS NULL;

-- RLS
ALTER TABLE identity_presences ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_fingerprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE delegated_authenticators ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_renewal_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_recovery_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users own identity presences" ON identity_presences FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users own device fingerprints via presence" ON device_fingerprints FOR ALL USING (
  EXISTS (SELECT 1 FROM identity_presences p WHERE p.id = presence_id AND p.user_id = auth.uid())
);
CREATE POLICY "Users own delegated authenticators via presence" ON delegated_authenticators FOR ALL USING (
  EXISTS (SELECT 1 FROM identity_presences p WHERE p.id = presence_id AND p.user_id = auth.uid())
);
CREATE POLICY "System challenge patterns" ON challenge_patterns FOR ALL USING (true);
CREATE POLICY "Users own session renewal schedules via presence" ON session_renewal_schedules FOR ALL USING (
  EXISTS (SELECT 1 FROM identity_presences p WHERE p.id = presence_id AND p.user_id = auth.uid())
);
CREATE POLICY "Users own access recovery attempts via presence" ON access_recovery_attempts FOR ALL USING (
  EXISTS (SELECT 1 FROM identity_presences p WHERE p.id = presence_id AND p.user_id = auth.uid())
);

-- Trigger
CREATE TRIGGER update_identity_presences_updated_at
  BEFORE UPDATE ON identity_presences FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_device_fingerprints_updated_at
  BEFORE UPDATE ON device_fingerprints FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_challenge_patterns_updated_at
  BEFORE UPDATE ON challenge_patterns FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_session_renewal_schedules_updated_at
  BEFORE UPDATE ON session_renewal_schedules FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 132_zero_touch_hardening.sql
-- ZERO-TOUCH PERFECTION & HARDENING
-- AEAD, keyring, presence locks, captcha cooldown, access_events, renewal locking.

-- ========== A2: KEYRING ==========
CREATE TABLE IF NOT EXISTS delegated_auth_keys (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  version INTEGER NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT false,
  kms_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rotated_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_delegated_auth_keys_active ON delegated_auth_keys(active) WHERE active = true;

-- ========== A1/A3/A5: DELEGATED AUTHENTICATORS (AEAD payload + one-chain) ==========
ALTER TABLE delegated_authenticators ALTER COLUMN encrypted_token DROP NOT NULL;
ALTER TABLE delegated_authenticators
  ADD COLUMN IF NOT EXISTS ciphertext BYTEA,
  ADD COLUMN IF NOT EXISTS nonce BYTEA,
  ADD COLUMN IF NOT EXISTS tag BYTEA,
  ADD COLUMN IF NOT EXISTS alg TEXT DEFAULT 'aes-256-gcm',
  ADD COLUMN IF NOT EXISTS key_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS associated_data_hash TEXT,
  ADD COLUMN IF NOT EXISTS payload_hash TEXT,
  ADD COLUMN IF NOT EXISTS chain_initiated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS single_use BOOLEAN NOT NULL DEFAULT true;

-- TTL: application enforces max 7 days on insert
-- (no CHECK here to allow existing rows; app uses clampTTL)

-- ========== A5: USAGE TRACKING ==========
CREATE TABLE IF NOT EXISTS delegated_auth_usage (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  authenticator_id TEXT NOT NULL REFERENCES delegated_authenticators(id) ON DELETE CASCADE,
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  run_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_delegated_auth_usage_authenticator ON delegated_auth_usage(authenticator_id);

-- ========== B4: CAPTCHA COOLDOWN ==========
ALTER TABLE identity_presences
  ADD COLUMN IF NOT EXISTS captcha_cooldown_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS captcha_count_24h INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS captcha_count_reset_at TIMESTAMPTZ;

-- ========== B1: RECONNECT_REQUIRED STATE ==========
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'identity_presences_risk_state_check'
  ) THEN
    ALTER TABLE identity_presences DROP CONSTRAINT identity_presences_risk_state_check;
  END IF;
  ALTER TABLE identity_presences ADD CONSTRAINT identity_presences_risk_state_check
    CHECK (risk_state IN ('healthy', 'aging', 'fragile', 'broken', 'reconnect_required'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ========== B2/B6: RENEWAL SCHEDULES + LOCKING ==========
ALTER TABLE session_renewal_schedules
  ADD COLUMN IF NOT EXISTS next_run_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS jitter_sec INTEGER NOT NULL DEFAULT 300,
  ADD COLUMN IF NOT EXISTS last_run_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'skipped', 'failed'));

CREATE TABLE IF NOT EXISTS presence_locks (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  presence_id TEXT NOT NULL REFERENCES identity_presences(id) ON DELETE CASCADE,
  locked_by_run_id UUID NOT NULL,
  locked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(presence_id)
);

CREATE INDEX IF NOT EXISTS idx_presence_locks_expires ON presence_locks(expires_at) WHERE expires_at > NOW();

-- ========== B5: CHALLENGE IN PROGRESS ==========
CREATE TABLE IF NOT EXISTS challenge_in_progress (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  presence_id TEXT NOT NULL REFERENCES identity_presences(id) ON DELETE CASCADE,
  run_id UUID NOT NULL,
  challenge_type TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(presence_id)
);

CREATE INDEX IF NOT EXISTS idx_challenge_in_progress_expires ON challenge_in_progress(expires_at);

-- ========== C1: ACCESS EVENTS ==========
CREATE TABLE IF NOT EXISTS access_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  presence_id TEXT NOT NULL REFERENCES identity_presences(id) ON DELETE CASCADE,
  run_id UUID,
  domain TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'renewal_scheduled', 'renewal_started', 'renewal_succeeded', 'renewal_failed',
    'captcha_seen', 'mfa_requested', 'login_wall_detected',
    'device_trusted', 'device_trust_degraded',
    'recovery_step_started', 'recovery_step_succeeded', 'recovery_step_failed',
    'ask_user_triggered'
  )),
  detail_json JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_access_events_presence ON access_events(presence_id);
CREATE INDEX IF NOT EXISTS idx_access_events_created ON access_events(presence_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_access_events_type ON access_events(event_type);

-- RLS
ALTER TABLE delegated_auth_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE delegated_auth_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE presence_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenge_in_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE access_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System delegated_auth_keys" ON delegated_auth_keys FOR ALL USING (true);
CREATE POLICY "System delegated_auth_usage" ON delegated_auth_usage FOR ALL USING (true);
CREATE POLICY "System presence_locks" ON presence_locks FOR ALL USING (true);
CREATE POLICY "System challenge_in_progress" ON challenge_in_progress FOR ALL USING (true);
CREATE POLICY "Users own access_events via presence" ON access_events FOR ALL USING (
  EXISTS (SELECT 1 FROM identity_presences p WHERE p.id = presence_id AND p.user_id = auth.uid())
);

-- Seed initial keyring version 1
INSERT INTO delegated_auth_keys (version, active) VALUES (1, true)
ON CONFLICT (version) DO NOTHING;



-- ============================================

-- Migration: 133_universal_login_orchestration.sql
-- UNIVERSAL LOGIN ORCHESTRATION + SITE COVERAGE
-- Auth playbooks, entry points, auth family graph, workspace selection.

-- ========== SECTION 1.1: AUTH SURFACES & ENTRY POINTS ==========
CREATE TABLE IF NOT EXISTS auth_surfaces (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_family_key TEXT NOT NULL,
  domain_fingerprint TEXT NOT NULL,
  surface_type TEXT NOT NULL CHECK (surface_type IN ('direct_login', 'sso', 'magic_link', 'oauth', 'workspace_selector')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(auth_family_key, domain_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_auth_surfaces_family ON auth_surfaces(auth_family_key);
CREATE INDEX IF NOT EXISTS idx_auth_surfaces_type ON auth_surfaces(surface_type);

CREATE TABLE IF NOT EXISTS auth_entry_points (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_surface_id TEXT NOT NULL REFERENCES auth_surfaces(id) ON DELETE CASCADE,
  url_hint TEXT,
  path_hint TEXT NOT NULL,
  label_hints JSONB DEFAULT '[]',
  method_hints JSONB DEFAULT '[]',
  success_rate DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (success_rate >= 0 AND success_rate <= 1),
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_entry_points_surface ON auth_entry_points(auth_surface_id);
CREATE INDEX IF NOT EXISTS idx_auth_entry_points_success ON auth_entry_points(success_rate DESC);

-- ========== SECTION 2.1: AUTH FAMILY GRAPH ==========
CREATE TABLE IF NOT EXISTS auth_family_graph (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_family_key TEXT NOT NULL,
  related_domain_fingerprint TEXT NOT NULL,
  relation_type TEXT NOT NULL CHECK (relation_type IN ('provider', 'customer_portal', 'workspace')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(auth_family_key, related_domain_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_auth_family_graph_family ON auth_family_graph(auth_family_key);
CREATE INDEX IF NOT EXISTS idx_auth_family_graph_related ON auth_family_graph(related_domain_fingerprint);

-- ========== WORKSPACE SELECTION ==========
CREATE TABLE IF NOT EXISTS workspace_selections (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_surface_id TEXT NOT NULL REFERENCES auth_surfaces(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL,
  workspace_name TEXT,
  selected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(auth_surface_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_workspace_selections_surface ON workspace_selections(auth_surface_id);
CREATE INDEX IF NOT EXISTS idx_workspace_selections_user ON workspace_selections(user_id);

-- RLS
ALTER TABLE auth_surfaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_entry_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_family_graph ENABLE ROW LEVEL SECURITY;
ALTER TABLE workspace_selections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System auth_surfaces" ON auth_surfaces FOR ALL USING (true);
CREATE POLICY "System auth_entry_points" ON auth_entry_points FOR ALL USING (true);
CREATE POLICY "System auth_family_graph" ON auth_family_graph FOR ALL USING (true);
CREATE POLICY "Users own workspace_selections" ON workspace_selections FOR ALL USING (auth.uid() = user_id);

-- Triggers
CREATE TRIGGER update_auth_surfaces_updated_at
  BEFORE UPDATE ON auth_surfaces FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_auth_entry_points_updated_at
  BEFORE UPDATE ON auth_entry_points FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_auth_family_graph_updated_at
  BEFORE UPDATE ON auth_family_graph FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 134_portal_intelligence.sql
-- UNIVERSAL PORTAL INTELLIGENCE LAYER (UPIL)
-- Global coverage network: learn per-internet, not per-user.

-- ========== SECTION 1: PORTAL BLUEPRINT MODEL ==========
CREATE TABLE IF NOT EXISTS portal_blueprints (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  auth_family_key TEXT NOT NULL,
  domain_fingerprint TEXT NOT NULL,
  site_category TEXT NOT NULL CHECK (site_category IN ('billing_portal', 'saas_dashboard', 'ecommerce', 'government', 'utility', 'banking_like')),
  confidence_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence_score >= 0 AND confidence_score <= 1),
  reliability_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (reliability_score >= 0 AND reliability_score <= 1),
  sample_size INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  previous_version_id TEXT REFERENCES portal_blueprints(id),
  last_validated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(auth_family_key, domain_fingerprint, version)
);

CREATE INDEX IF NOT EXISTS idx_portal_blueprints_family ON portal_blueprints(auth_family_key);
CREATE INDEX IF NOT EXISTS idx_portal_blueprints_category ON portal_blueprints(site_category);
CREATE INDEX IF NOT EXISTS idx_portal_blueprints_reliability ON portal_blueprints(reliability_score DESC);
CREATE INDEX IF NOT EXISTS idx_portal_blueprints_confidence ON portal_blueprints(confidence_score DESC);

CREATE TABLE IF NOT EXISTS portal_routes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  blueprint_id TEXT NOT NULL REFERENCES portal_blueprints(id) ON DELETE CASCADE,
  goal_type TEXT NOT NULL,
  route_signature_hash TEXT NOT NULL,
  nav_patterns_json JSONB NOT NULL DEFAULT '[]',
  landmark_sequence_json JSONB NOT NULL DEFAULT '[]',
  success_rate DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (success_rate >= 0 AND success_rate <= 1),
  avg_steps DECIMAL(5, 2),
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(blueprint_id, goal_type, route_signature_hash)
);

CREATE INDEX IF NOT EXISTS idx_portal_routes_blueprint ON portal_routes(blueprint_id);
CREATE INDEX IF NOT EXISTS idx_portal_routes_goal ON portal_routes(goal_type);
CREATE INDEX IF NOT EXISTS idx_portal_routes_success ON portal_routes(success_rate DESC);

CREATE TABLE IF NOT EXISTS portal_verifiers (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  blueprint_id TEXT NOT NULL REFERENCES portal_blueprints(id) ON DELETE CASCADE,
  goal_type TEXT NOT NULL,
  independence_classes_json JSONB NOT NULL DEFAULT '[]',
  signals_json JSONB NOT NULL DEFAULT '[]',
  reliability_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (reliability_score >= 0 AND reliability_score <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(blueprint_id, goal_type)
);

CREATE INDEX IF NOT EXISTS idx_portal_verifiers_blueprint ON portal_verifiers(blueprint_id);
CREATE INDEX IF NOT EXISTS idx_portal_verifiers_goal ON portal_verifiers(goal_type);

CREATE TABLE IF NOT EXISTS portal_recovery_patterns (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  blueprint_id TEXT NOT NULL REFERENCES portal_blueprints(id) ON DELETE CASCADE,
  blocker_type TEXT NOT NULL CHECK (blocker_type IN ('captcha', 'login_loop', 'modal', 'workspace', 'timeout')),
  resolution_strategy_json JSONB NOT NULL DEFAULT '{}',
  success_rate DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (success_rate >= 0 AND success_rate <= 1),
  sample_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(blueprint_id, blocker_type)
);

CREATE INDEX IF NOT EXISTS idx_portal_recovery_blueprint ON portal_recovery_patterns(blueprint_id);
CREATE INDEX IF NOT EXISTS idx_portal_recovery_blocker ON portal_recovery_patterns(blocker_type);

CREATE TABLE IF NOT EXISTS portal_capabilities (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  blueprint_id TEXT NOT NULL REFERENCES portal_blueprints(id) ON DELETE CASCADE,
  supported_goals_json JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(blueprint_id)
);

CREATE INDEX IF NOT EXISTS idx_portal_capabilities_blueprint ON portal_capabilities(blueprint_id);

-- ========== SECTION 7: COVERAGE METRIC ==========
CREATE TABLE IF NOT EXISTS coverage_stats (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  total_domains_seen INTEGER NOT NULL DEFAULT 0,
  total_domains_operable INTEGER NOT NULL DEFAULT 0,
  avg_attempts_to_success DECIMAL(5, 2),
  zero_touch_success_rate DECIMAL(3, 2) CHECK (zero_touch_success_rate >= 0 AND zero_touch_success_rate <= 1),
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS
ALTER TABLE portal_blueprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_routes ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_verifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_recovery_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE portal_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE coverage_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System portal_blueprints" ON portal_blueprints FOR ALL USING (true);
CREATE POLICY "System portal_routes" ON portal_routes FOR ALL USING (true);
CREATE POLICY "System portal_verifiers" ON portal_verifiers FOR ALL USING (true);
CREATE POLICY "System portal_recovery_patterns" ON portal_recovery_patterns FOR ALL USING (true);
CREATE POLICY "System portal_capabilities" ON portal_capabilities FOR ALL USING (true);
CREATE POLICY "System coverage_stats" ON coverage_stats FOR ALL USING (true);

-- Triggers
CREATE TRIGGER update_portal_blueprints_updated_at
  BEFORE UPDATE ON portal_blueprints FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_portal_routes_updated_at
  BEFORE UPDATE ON portal_routes FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_portal_verifiers_updated_at
  BEFORE UPDATE ON portal_verifiers FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_portal_recovery_patterns_updated_at
  BEFORE UPDATE ON portal_recovery_patterns FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_portal_capabilities_updated_at
  BEFORE UPDATE ON portal_capabilities FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 135_authoritative_state.sql
-- ECONOMIC LOCK-IN LAYER (ELIL) — Authoritative State Model
-- ExecutionOS maintains canonical "state of reality" other systems depend on.

-- ========== SECTION 1: AUTHORITATIVE STATE MODEL ==========
CREATE TABLE IF NOT EXISTS authoritative_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  subject_fingerprint TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('valid', 'invalid', 'pending', 'unknown', 'revoked')),
  confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  verification_basis_json JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_authoritative_states_org ON authoritative_states(organization_id);
CREATE INDEX IF NOT EXISTS idx_authoritative_states_subject ON authoritative_states(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_authoritative_states_state ON authoritative_states(state);
CREATE INDEX IF NOT EXISTS idx_authoritative_states_expires ON authoritative_states(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS state_dependencies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  dependent_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  minimum_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.8 CHECK (minimum_confidence >= 0 AND minimum_confidence <= 1),
  required_state TEXT NOT NULL CHECK (required_state IN ('valid', 'invalid', 'pending', 'unknown', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_state_dependencies_system ON state_dependencies(dependent_system);
CREATE INDEX IF NOT EXISTS idx_state_dependencies_subject ON state_dependencies(subject_type);

-- ========== SECTION 3: PRE-TRANSACTION GUARD ==========
CREATE TABLE IF NOT EXISTS transaction_intents (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  external_system TEXT NOT NULL,
  intended_action TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decision TEXT CHECK (decision IN ('allow', 'deny', 'review')),
  decision_at TIMESTAMPTZ,
  risk_level TEXT,
  reason_code TEXT,
  confidence DECIMAL(3, 2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transaction_intents_system ON transaction_intents(external_system);
CREATE INDEX IF NOT EXISTS idx_transaction_intents_subject ON transaction_intents(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_transaction_intents_requested ON transaction_intents(requested_at);

-- ========== SECTION 4: STATE SUBSCRIPTIONS ==========
CREATE TABLE IF NOT EXISTS external_subscriptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  callback_url TEXT NOT NULL,
  minimum_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.7 CHECK (minimum_confidence >= 0 AND minimum_confidence <= 1),
  secret_hash TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_external_subscriptions_subject ON external_subscriptions(subject_type);
CREATE INDEX IF NOT EXISTS idx_external_subscriptions_active ON external_subscriptions(active) WHERE active = true;

-- ========== SECTION 5: DISPUTE PROTECTION ==========
CREATE TABLE IF NOT EXISTS dispute_resolution_cases (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  transaction_intent_id TEXT REFERENCES transaction_intents(id),
  authoritative_state_id TEXT REFERENCES authoritative_states(id),
  original_decision TEXT NOT NULL,
  contradiction_reason TEXT NOT NULL,
  remediation_steps JSONB DEFAULT '[]',
  liability_status TEXT CHECK (liability_status IN ('open', 'acknowledged', 'resolved', 'escalated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispute_resolution_org ON dispute_resolution_cases(organization_id);
CREATE INDEX IF NOT EXISTS idx_dispute_resolution_status ON dispute_resolution_cases(liability_status);

-- RLS
ALTER TABLE authoritative_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE state_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE transaction_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE external_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispute_resolution_cases ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org authoritative_states" ON authoritative_states FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "System state_dependencies" ON state_dependencies FOR ALL USING (true);
CREATE POLICY "System transaction_intents" ON transaction_intents FOR ALL USING (true);
CREATE POLICY "System external_subscriptions" ON external_subscriptions FOR ALL USING (true);
CREATE POLICY "Org dispute_resolution" ON dispute_resolution_cases FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Triggers
CREATE TRIGGER update_authoritative_states_updated_at
  BEFORE UPDATE ON authoritative_states FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_state_dependencies_updated_at
  BEFORE UPDATE ON state_dependencies FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_external_subscriptions_updated_at
  BEFORE UPDATE ON external_subscriptions FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_dispute_resolution_updated_at
  BEFORE UPDATE ON dispute_resolution_cases FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 136_bilateral_trust_network.sql
-- BILATERAL TRUST NETWORK (BTN)
-- ExecutionOS as neutral verification layer; two organizations rely on shared operational truth.

-- ========== SECTION 1: COUNTERPARTY LINK MODEL ==========
CREATE TABLE IF NOT EXISTS counterparty_links (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL CHECK (relationship_type IN ('vendor', 'customer', 'partner', 'platform')),
  trust_mode TEXT NOT NULL DEFAULT 'observe' CHECK (trust_mode IN ('observe', 'assist', 'enforce')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_id)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_links_org_a ON counterparty_links(org_a_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_links_org_b ON counterparty_links(org_b_id);

CREATE TABLE IF NOT EXISTS shared_subjects (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  counterparty_link_id TEXT NOT NULL REFERENCES counterparty_links(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  subject_fingerprint TEXT NOT NULL,
  authoritative_state_id TEXT REFERENCES authoritative_states(id) ON DELETE SET NULL,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(counterparty_link_id, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_shared_subjects_link ON shared_subjects(counterparty_link_id);
CREATE INDEX IF NOT EXISTS idx_shared_subjects_state ON shared_subjects(authoritative_state_id);

-- ========== SECTION 2: MUTUAL STATE ACCEPTANCE ==========
CREATE TABLE IF NOT EXISTS state_acceptance_policies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  minimum_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.85 CHECK (minimum_confidence >= 0 AND minimum_confidence <= 1),
  accepted_from_executionos BOOLEAN NOT NULL DEFAULT false,
  auto_accept_actions JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type)
);

CREATE INDEX IF NOT EXISTS idx_state_acceptance_org ON state_acceptance_policies(organization_id);
CREATE INDEX IF NOT EXISTS idx_state_acceptance_subject ON state_acceptance_policies(subject_type);

-- ========== SECTION 3: SHARED STATE BROADCAST ==========
CREATE TABLE IF NOT EXISTS bilateral_confirmations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  authoritative_state_id TEXT NOT NULL REFERENCES authoritative_states(id) ON DELETE CASCADE,
  counterparty_link_id TEXT NOT NULL REFERENCES counterparty_links(id) ON DELETE CASCADE,
  org_a_action TEXT,
  org_b_action TEXT,
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bilateral_confirmations_state ON bilateral_confirmations(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_bilateral_confirmations_link ON bilateral_confirmations(counterparty_link_id);

-- ========== SECTION 4: DISPUTE ELIMINATION MODE ==========
CREATE TABLE IF NOT EXISTS dispute_override_rules (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  fallback_mode TEXT NOT NULL CHECK (fallback_mode IN ('manual_review', 'executionos_final')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type)
);

CREATE INDEX IF NOT EXISTS idx_dispute_override_org ON dispute_override_rules(organization_id);

-- ========== SECTION 6: NETWORK METRICS ==========
CREATE TABLE IF NOT EXISTS network_acceptance_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  subject_type TEXT NOT NULL,
  prevented_manual_reviews INTEGER NOT NULL DEFAULT 0,
  prevented_disputes INTEGER NOT NULL DEFAULT 0,
  automated_transactions INTEGER NOT NULL DEFAULT 0,
  event_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_network_acceptance_subject ON network_acceptance_events(subject_type);
CREATE INDEX IF NOT EXISTS idx_network_acceptance_event_at ON network_acceptance_events(event_at);

-- RLS
ALTER TABLE counterparty_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE shared_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE state_acceptance_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE bilateral_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispute_override_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE network_acceptance_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org counterparty_links (a or b)" ON counterparty_links FOR ALL USING (
  org_a_id IN (SELECT id FROM organizations WHERE id = org_a_id)
  OR org_b_id IN (SELECT id FROM organizations WHERE id = org_b_id)
);
CREATE POLICY "Link shared_subjects" ON shared_subjects FOR ALL USING (
  counterparty_link_id IN (SELECT id FROM counterparty_links)
);
CREATE POLICY "Org state_acceptance_policies" ON state_acceptance_policies FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Link bilateral_confirmations" ON bilateral_confirmations FOR ALL USING (
  counterparty_link_id IN (SELECT id FROM counterparty_links)
);
CREATE POLICY "Org dispute_override_rules" ON dispute_override_rules FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "System network_acceptance_events" ON network_acceptance_events FOR ALL USING (true);

-- Triggers
CREATE TRIGGER update_counterparty_links_updated_at
  BEFORE UPDATE ON counterparty_links FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_shared_subjects_updated_at
  BEFORE UPDATE ON shared_subjects FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_state_acceptance_policies_updated_at
  BEFORE UPDATE ON state_acceptance_policies FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_dispute_override_rules_updated_at
  BEFORE UPDATE ON dispute_override_rules FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 137_counterparty_adoption.sql
-- COUNTERPARTY ADOPTION LAYER (CAL)
-- Delivery reliability, action adapters, idempotency.

-- ========== SECTION 4: DELIVERY QUEUE ==========
CREATE TABLE IF NOT EXISTS deliveries (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  destination_type TEXT NOT NULL CHECK (destination_type IN ('webhook', 'elil_subscription', 'btn_broadcast')),
  destination_url TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TIMESTAMPTZ,
  last_error TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_deliveries_idempotency ON deliveries(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_deliveries_status ON deliveries(status);
CREATE INDEX IF NOT EXISTS idx_deliveries_next_retry ON deliveries(next_retry_at) WHERE status = 'pending';

-- ========== SECTION 3: ACTION ADAPTERS ==========
CREATE TABLE IF NOT EXISTS counterparty_action_adapters (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disabled' CHECK (status IN ('enabled', 'disabled')),
  config_ref TEXT,
  allowed_actions JSONB NOT NULL DEFAULT '[]',
  min_confidence DECIMAL(3, 2) NOT NULL DEFAULT 0.85 CHECK (min_confidence >= 0 AND min_confidence <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, system_name)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_action_adapters_org ON counterparty_action_adapters(organization_id);

CREATE TABLE IF NOT EXISTS adapter_action_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  adapter_id TEXT NOT NULL REFERENCES counterparty_action_adapters(id) ON DELETE CASCADE,
  authoritative_state_id TEXT NOT NULL,
  action_type TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('executed', 'skipped_idempotent', 'skipped_policy', 'error')),
  external_id TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_adapter_action_records_adapter ON adapter_action_records(adapter_id);

-- RLS
ALTER TABLE deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE counterparty_action_adapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE adapter_action_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org deliveries" ON deliveries FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org counterparty_action_adapters" ON counterparty_action_adapters FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Adapter adapter_action_records" ON adapter_action_records FOR ALL USING (
  adapter_id IN (SELECT id FROM counterparty_action_adapters)
);

CREATE TRIGGER update_deliveries_updated_at
  BEFORE UPDATE ON deliveries FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_counterparty_action_adapters_updated_at
  BEFORE UPDATE ON counterparty_action_adapters FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 138_economic_enforcement.sql
-- ECONOMIC ENFORCEMENT LAYER (EEL)
-- Operational validity boundary: operations invalid/reversible/unsafe unless ExecutionOS validates.

-- ========== SECTION 1: OPERATION VALIDITY STATES ==========
CREATE TABLE IF NOT EXISTS operational_validity (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  subject_fingerprint TEXT NOT NULL,
  validity_state TEXT NOT NULL CHECK (validity_state IN ('valid', 'provisionally_valid', 'invalid', 'unknown', 'revoked')),
  validated_by_attestation_id TEXT,
  validated_confidence DECIMAL(3, 2) CHECK (validated_confidence >= 0 AND validated_confidence <= 1),
  consequence_mode TEXT NOT NULL DEFAULT 'none' CHECK (consequence_mode IN ('none', 'revert', 'flag', 'hold')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  last_checked_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_operational_validity_org ON operational_validity(organization_id);
CREATE INDEX IF NOT EXISTS idx_operational_validity_state ON operational_validity(validity_state);
CREATE INDEX IF NOT EXISTS idx_operational_validity_expires ON operational_validity(expires_at) WHERE expires_at IS NOT NULL;

-- ========== SECTION 2: POST-TRANSACTION VIOLATIONS ==========
CREATE TABLE IF NOT EXISTS operational_violations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  performed_action TEXT NOT NULL,
  transaction_intent_id TEXT REFERENCES transaction_intents(id),
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  estimated_cost DECIMAL(12, 2),
  recommended_resolution TEXT,
  auto_resolution_possible BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'remediating', 'resolved', 'escalated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operational_violations_system ON operational_violations(external_system);
CREATE INDEX IF NOT EXISTS idx_operational_violations_status ON operational_violations(status);

-- ========== SECTION 3: REMEDIATION STRATEGIES ==========
CREATE TABLE IF NOT EXISTS remediation_strategies (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  workflow_name TEXT NOT NULL,
  reversal_action TEXT NOT NULL,
  compensation_required BOOLEAN NOT NULL DEFAULT false,
  escalation_after_hours INTEGER NOT NULL DEFAULT 24,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(subject_type, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_remediation_strategies_subject ON remediation_strategies(subject_type);

-- ========== SECTION 5: OPERATIONAL COST EVENTS ==========
CREATE TABLE IF NOT EXISTS operational_cost_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  external_system TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('violation', 'review_avoided', 'remediation_triggered', 'reversal_success')),
  prevented_cost DECIMAL(12, 2),
  incurred_cost DECIMAL(12, 2),
  violation_count INTEGER NOT NULL DEFAULT 0,
  review_time_saved_minutes INTEGER,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operational_cost_events_system ON operational_cost_events(external_system);
CREATE INDEX IF NOT EXISTS idx_operational_cost_events_timestamp ON operational_cost_events(timestamp);

-- RLS
ALTER TABLE operational_validity ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_violations ENABLE ROW LEVEL SECURITY;
ALTER TABLE remediation_strategies ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_cost_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org operational_validity" ON operational_validity FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org operational_violations" ON operational_violations FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "System remediation_strategies" ON remediation_strategies FOR ALL USING (true);
CREATE POLICY "Org operational_cost_events" ON operational_cost_events FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

CREATE TRIGGER update_operational_validity_updated_at
  BEFORE UPDATE ON operational_validity FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_operational_violations_updated_at
  BEFORE UPDATE ON operational_violations FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_remediation_strategies_updated_at
  BEFORE UPDATE ON remediation_strategies FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 139_eel_production_hardening.sql
-- EEL PRODUCTION HARDENING
-- organization_id on transaction_intents; remediation strategy adapter mapping; delivery queue lock.

-- ========== SECTION 1: transaction_intents.organization_id ==========
ALTER TABLE transaction_intents
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_transaction_intents_org_created
  ON transaction_intents(organization_id, created_at);

-- ========== SECTION 2: remediation_strategies adapter mapping ==========
ALTER TABLE remediation_strategies
  ADD COLUMN IF NOT EXISTS system_name TEXT,
  ADD COLUMN IF NOT EXISTS adapter_action TEXT,
  ADD COLUMN IF NOT EXISTS min_confidence NUMERIC DEFAULT 0.7 CHECK (min_confidence >= 0 AND min_confidence <= 1),
  ADD COLUMN IF NOT EXISTS requires_dispute_override BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN remediation_strategies.reversal_action IS 'Deprecated: use adapter_action + system_name';
COMMENT ON COLUMN remediation_strategies.adapter_action IS 'Canonical action key e.g. jira.close_ticket_confirmed, xero.request_refund';

-- ========== SECTION 3: deliveries status 'running' for lock ==========
ALTER TABLE deliveries DROP CONSTRAINT IF EXISTS deliveries_status_check;
ALTER TABLE deliveries ADD CONSTRAINT deliveries_status_check
  CHECK (status IN ('pending', 'running', 'sent', 'failed'));



-- ============================================

-- Migration: 140_execution_authorizations.sql
-- TRANSACTION GATE MODE — Short-lived execution authorization tokens
-- External systems require a valid token before executing high-risk workflows.

CREATE TABLE IF NOT EXISTS execution_authorizations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  intended_action TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('allow', 'deny', 'review')),
  confidence NUMERIC CHECK (confidence >= 0 AND confidence <= 1),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  token_hash TEXT NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT false,
  reason_code TEXT,
  verification_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_execution_authorizations_token_hash ON execution_authorizations(token_hash);
CREATE INDEX IF NOT EXISTS idx_execution_authorizations_org_subject ON execution_authorizations(organization_id, subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_execution_authorizations_expires ON execution_authorizations(expires_at) WHERE revoked = false;

ALTER TABLE execution_authorizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "System execution_authorizations" ON execution_authorizations FOR ALL USING (true);



-- ============================================

-- Migration: 141_npe_propagation.sql
-- NETWORK PROPAGATION ENGINE (NPE)
-- verified_workflows defaults; workflow_compliance_status.

-- Extend verified_workflows
ALTER TABLE verified_workflows
  ADD COLUMN IF NOT EXISTS default_gate_mode BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS default_required BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS risk_category TEXT;

-- Workflow compliance status (org-level)
CREATE TABLE IF NOT EXISTS workflow_compliance_status (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  required BOOLEAN NOT NULL DEFAULT false,
  gate_mode BOOLEAN NOT NULL DEFAULT false,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  compliant BOOLEAN NOT NULL DEFAULT true,
  noncompliance_count_30d INTEGER NOT NULL DEFAULT 0,
  last_violation_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_workflow_compliance_org ON workflow_compliance_status(organization_id);
CREATE INDEX IF NOT EXISTS idx_workflow_compliance_compliant ON workflow_compliance_status(compliant) WHERE compliant = false;

ALTER TABLE workflow_compliance_status ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org workflow_compliance_status" ON workflow_compliance_status FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

CREATE TRIGGER update_workflow_compliance_status_updated_at
  BEFORE UPDATE ON workflow_compliance_status FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 142_vnel_delegated_workflows.sql
-- VENDOR NATIVE ENFORCEMENT LAYER (VNEL)
-- Delegated workflows, delegation intents, counterparty delegation_mode.

-- ========== SECTION 1: DELEGATED WORKFLOW CONTRACT ==========
CREATE TABLE IF NOT EXISTS delegated_workflows (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  execution_mode TEXT NOT NULL CHECK (execution_mode IN ('assist', 'execute', 'enforce')),
  authority_required BOOLEAN NOT NULL DEFAULT true,
  requires_attestation BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_delegated_workflows_org ON delegated_workflows(organization_id);
CREATE INDEX IF NOT EXISTS idx_delegated_workflows_system ON delegated_workflows(external_system);

-- Delegation intents (record of each delegate/execute request)
CREATE TABLE IF NOT EXISTS delegation_intents (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  tracking_id TEXT NOT NULL UNIQUE,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  intended_action TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'completed', 'failed', 'denied', 'review')),
  run_id TEXT,
  final_state TEXT,
  attestation_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_delegation_intents_tracking ON delegation_intents(tracking_id);
CREATE INDEX IF NOT EXISTS idx_delegation_intents_org ON delegation_intents(organization_id);
CREATE INDEX IF NOT EXISTS idx_delegation_intents_status ON delegation_intents(status);

-- ========== SECTION 4: COUNTERPARTY DELEGATION MODE ==========
ALTER TABLE counterparty_links
  ADD COLUMN IF NOT EXISTS delegation_mode BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delegation_callback_url TEXT;

-- RLS
ALTER TABLE delegated_workflows ENABLE ROW LEVEL SECURITY;
ALTER TABLE delegation_intents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org delegated_workflows" ON delegated_workflows FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org delegation_intents" ON delegation_intents FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Triggers
CREATE TRIGGER update_delegated_workflows_updated_at
  BEFORE UPDATE ON delegated_workflows FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_delegation_intents_updated_at
  BEFORE UPDATE ON delegation_intents FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 143_licl_liability_coverages.sql
-- LIABILITY & INSURANCE CONVERSION LAYER (LICL)
-- ExecutionOS outcomes become insurable operational guarantees.

-- ========== SECTION 1: LIABILITY COVERAGE MODEL ==========
CREATE TABLE IF NOT EXISTS liability_coverages (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  coverage_type TEXT NOT NULL CHECK (coverage_type IN ('billing', 'access', 'cancellation', 'refund', 'compliance')),
  max_coverage_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (max_coverage_amount >= 0),
  deductible NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (deductible >= 0),
  active BOOLEAN NOT NULL DEFAULT true,
  policy_version TEXT NOT NULL DEFAULT '1.0',
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_liability_coverages_org ON liability_coverages(organization_id);
CREATE INDEX IF NOT EXISTS idx_liability_coverages_type ON liability_coverages(coverage_type);
CREATE INDEX IF NOT EXISTS idx_liability_coverages_active ON liability_coverages(active) WHERE active = true;

-- ========== SECTION 2: COVERED EXECUTION RECORDS ==========
CREATE TABLE IF NOT EXISTS covered_executions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  delegation_intent_id TEXT REFERENCES delegation_intents(id) ON DELETE SET NULL,
  attestation_id TEXT,
  authoritative_state_id TEXT REFERENCES authoritative_states(id) ON DELETE SET NULL,
  coverage_id TEXT NOT NULL REFERENCES liability_coverages(id) ON DELETE CASCADE,
  covered BOOLEAN NOT NULL DEFAULT true,
  coverage_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  risk_score NUMERIC(5, 4) NOT NULL DEFAULT 0 CHECK (risk_score >= 0 AND risk_score <= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_covered_executions_intent ON covered_executions(delegation_intent_id);
CREATE INDEX IF NOT EXISTS idx_covered_executions_coverage ON covered_executions(coverage_id);
CREATE INDEX IF NOT EXISTS idx_covered_executions_authoritative ON covered_executions(authoritative_state_id);

-- ========== SECTION 5: CLAIM TRIGGERING ==========
CREATE TABLE IF NOT EXISTS liability_claims (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  covered_execution_id TEXT NOT NULL REFERENCES covered_executions(id) ON DELETE CASCADE,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('contradiction', 'reversal_failure', 'dispute_loss')),
  claim_status TEXT NOT NULL DEFAULT 'open' CHECK (claim_status IN ('open', 'investigating', 'approved', 'denied', 'paid')),
  payout_amount NUMERIC(14, 2) DEFAULT 0 CHECK (payout_amount >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_liability_claims_execution ON liability_claims(covered_execution_id);
CREATE INDEX IF NOT EXISTS idx_liability_claims_status ON liability_claims(claim_status);

-- ========== SECTION 6: RISK POOL METRICS ==========
CREATE TABLE IF NOT EXISTS risk_pool_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  scope TEXT NOT NULL DEFAULT 'global' CHECK (scope IN ('global', 'organization')),
  total_covered_executions INTEGER NOT NULL DEFAULT 0,
  contradiction_count INTEGER NOT NULL DEFAULT 0,
  contradiction_rate NUMERIC(8, 6) NOT NULL DEFAULT 0,
  total_payout NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_coverage_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payout_ratio NUMERIC(8, 6) NOT NULL DEFAULT 0,
  rolling_confidence_adjustment NUMERIC(5, 4) NOT NULL DEFAULT 0,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, scope)
);

CREATE INDEX IF NOT EXISTS idx_risk_pool_metrics_org ON risk_pool_metrics(organization_id);

-- RLS
ALTER TABLE liability_coverages ENABLE ROW LEVEL SECURITY;
ALTER TABLE covered_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE liability_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE risk_pool_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org liability_coverages" ON liability_coverages FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org covered_executions via coverage" ON covered_executions FOR ALL USING (
  coverage_id IN (SELECT id FROM liability_coverages)
);
CREATE POLICY "Org liability_claims via covered" ON liability_claims FOR ALL USING (
  covered_execution_id IN (SELECT id FROM covered_executions WHERE coverage_id IN (SELECT id FROM liability_coverages))
);
CREATE POLICY "Org risk_pool_metrics" ON risk_pool_metrics FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Triggers
CREATE TRIGGER update_liability_coverages_updated_at
  BEFORE UPDATE ON liability_coverages FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 144_rrl_evidence_ledger.sql
-- REGULATORY RECOGNITION LAYER (RRL)
-- Immutable evidence ledger, compliance mappings. Audit-grade proof.

-- ========== SECTION 1: IMMUTABLE EVIDENCE LEDGER ==========
CREATE TABLE IF NOT EXISTS evidence_ledger (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  record_type TEXT NOT NULL CHECK (record_type IN ('execution', 'verification', 'attestation', 'coverage', 'claim')),
  reference_id TEXT NOT NULL,
  record_hash TEXT NOT NULL,
  previous_hash TEXT,
  merkle_root TEXT,
  payload_json JSONB DEFAULT '{}',
  signature TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evidence_ledger_org ON evidence_ledger(organization_id);
CREATE INDEX IF NOT EXISTS idx_evidence_ledger_type ON evidence_ledger(record_type);
CREATE INDEX IF NOT EXISTS idx_evidence_ledger_created ON evidence_ledger(created_at);
CREATE INDEX IF NOT EXISTS idx_evidence_ledger_reference ON evidence_ledger(reference_id);

-- ========== SECTION 4: COMPLIANCE MAPPING ==========
CREATE TABLE IF NOT EXISTS compliance_mappings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  framework TEXT NOT NULL CHECK (framework IN ('SOC2', 'ISO27001', 'PCI', 'internal_controls')),
  control_id TEXT NOT NULL,
  evidence_type TEXT NOT NULL CHECK (evidence_type IN ('execution', 'verification', 'attestation', 'coverage', 'claim')),
  mapping_description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(framework, control_id, evidence_type)
);

CREATE INDEX IF NOT EXISTS idx_compliance_mappings_framework ON compliance_mappings(framework);
CREATE INDEX IF NOT EXISTS idx_compliance_mappings_evidence ON compliance_mappings(evidence_type);

-- RLS
ALTER TABLE evidence_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE compliance_mappings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org evidence_ledger" ON evidence_ledger FOR ALL USING (
  organization_id IS NULL OR organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "System compliance_mappings" ON compliance_mappings FOR SELECT USING (true);
CREATE POLICY "System compliance_mappings_manage" ON compliance_mappings FOR ALL USING (true);

-- Trigger for compliance_mappings updated_at
CREATE TRIGGER update_compliance_mappings_updated_at
  BEFORE UPDATE ON compliance_mappings FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

-- ========== APPEND-ONLY ENFORCEMENT ==========
-- Evidence ledger is immutable - prevent UPDATE and DELETE operations
CREATE OR REPLACE FUNCTION prevent_evidence_ledger_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Evidence ledger is append-only. UPDATE and DELETE operations are not allowed.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prevent_evidence_ledger_update
  BEFORE UPDATE ON evidence_ledger
  FOR EACH ROW EXECUTE FUNCTION prevent_evidence_ledger_modification();

CREATE TRIGGER prevent_evidence_ledger_delete
  BEFORE DELETE ON evidence_ledger
  FOR EACH ROW EXECUTE FUNCTION prevent_evidence_ledger_modification();

-- Example compliance mappings (link ledger evidence types to controls)
INSERT INTO compliance_mappings (framework, control_id, evidence_type, mapping_description) VALUES
  ('SOC2', 'CC7.2', 'execution', 'Change management: subscription cancellation and other delegated executions as change evidence'),
  ('SOC2', 'CC7.2', 'verification', 'Authoritative state changes as verification of change outcomes'),
  ('SOC2', 'CC6.1', 'attestation', 'Attestations as logical access evidence'),
  ('internal_controls', 'execution_trail', 'execution', 'Delegated execution ledger entries'),
  ('internal_controls', 'coverage_audit', 'coverage', 'Covered execution records for liability audit'),
  ('internal_controls', 'claim_trail', 'claim', 'Liability claim records')
ON CONFLICT (framework, control_id, evidence_type) DO NOTHING;



-- ============================================

-- Migration: 145_iosl_settlement_records.sql
-- INTER-ORGANIZATION SETTLEMENT LAYER (IOSL)
-- Shared settlement records; operational clearing network.

-- ========== SECTION 1: SHARED SETTLEMENT RECORDS ==========
CREATE TABLE IF NOT EXISTS settlement_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  subject_type TEXT NOT NULL CHECK (subject_type IN ('invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access')),
  subject_fingerprint TEXT NOT NULL,
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('cancellation', 'refund', 'payment', 'access_revocation', 'obligation_fulfilled')),
  authoritative_state_id TEXT NOT NULL REFERENCES authoritative_states(id) ON DELETE CASCADE,
  attestation_id TEXT,
  settlement_status TEXT NOT NULL DEFAULT 'pending' CHECK (settlement_status IN ('pending', 'settled', 'rejected')),
  finality_level TEXT NOT NULL DEFAULT 'soft' CHECK (finality_level IN ('soft', 'firm', 'irreversible')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_settlement_records_org_a ON settlement_records(org_a_id);
CREATE INDEX IF NOT EXISTS idx_settlement_records_org_b ON settlement_records(org_b_id);
CREATE INDEX IF NOT EXISTS idx_settlement_records_subject ON settlement_records(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_settlement_records_state ON settlement_records(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_settlement_records_status ON settlement_records(settlement_status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_settlement_records_unique ON settlement_records(authoritative_state_id, org_a_id, org_b_id);

-- Add 'settlement' to evidence_ledger record_type (Section 5)
ALTER TABLE evidence_ledger DROP CONSTRAINT IF EXISTS evidence_ledger_record_type_check;
ALTER TABLE evidence_ledger ADD CONSTRAINT evidence_ledger_record_type_check
  CHECK (record_type IN ('execution', 'verification', 'attestation', 'coverage', 'claim', 'settlement'));

-- RLS
ALTER TABLE settlement_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org settlement_records (a or b)" ON settlement_records FOR ALL USING (
  org_a_id IN (SELECT id FROM organizations WHERE id = org_a_id)
  OR org_b_id IN (SELECT id FROM organizations WHERE id = org_b_id)
);



-- ============================================

-- Migration: 146_ddl_operational_preferences.sql
-- DEFAULT DEPENDENCE LAYER (DDL)
-- Operational preference model; adaptation tracking.

-- ========== SECTION 1: OPERATIONAL PREFERENCE MODEL ==========
CREATE TABLE IF NOT EXISTS operational_preferences (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  prefers_executionos BOOLEAN NOT NULL DEFAULT true,
  degrade_without_executionos BOOLEAN NOT NULL DEFAULT true,
  block_on_contradiction BOOLEAN NOT NULL DEFAULT true,
  fast_path_on_settlement BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_operational_preferences_system ON operational_preferences(system_name);

-- ========== SECTION 6: ADAPTATION TRACKING ==========
CREATE TABLE IF NOT EXISTS system_adaptations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  system_name TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  optimized_for_executionos BOOLEAN NOT NULL DEFAULT true,
  executions_fast_pathed INTEGER NOT NULL DEFAULT 0,
  executions_slow_pathed INTEGER NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(system_name, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_system_adaptations_system ON system_adaptations(system_name);

-- RLS
ALTER TABLE operational_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_adaptations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "System operational_preferences" ON operational_preferences FOR ALL USING (true);
CREATE POLICY "System system_adaptations" ON system_adaptations FOR ALL USING (true);

-- Triggers
CREATE TRIGGER update_operational_preferences_updated_at
  BEFORE UPDATE ON operational_preferences FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();
CREATE TRIGGER update_system_adaptations_updated_at
  BEFORE UPDATE ON system_adaptations FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 147_invariant_enforcement.sql
-- INVARIANT ENFORCEMENT — ExecutionOS as coordination protocol
-- Enforces irreversible operational reality across all boundaries

-- ========== SECTION 1: OPERATIONAL VIOLATIONS ==========
CREATE TABLE IF NOT EXISTS operational_violations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT,
  workflow_name TEXT,
  violation_type TEXT NOT NULL CHECK (violation_type IN (
    'invalid_finality_transition',
    'contradiction_ignored',
    'manual_action_after_deny',
    'bypass_executionos',
    'finality_downgrade_attempt',
    'duplicate_execution',
    'idempotency_violation'
  )),
  violation_reason TEXT NOT NULL,
  subject_type TEXT,
  subject_fingerprint TEXT,
  conflict_basis TEXT, -- attestation_id | state_id | verification_hash
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  escalation_level TEXT DEFAULT 'warning' CHECK (escalation_level IN ('warning', 'gate_mode', 'blocked'))
);

CREATE INDEX IF NOT EXISTS idx_operational_violations_org ON operational_violations(organization_id);
CREATE INDEX IF NOT EXISTS idx_operational_violations_system ON operational_violations(external_system, workflow_name);
CREATE INDEX IF NOT EXISTS idx_operational_violations_type ON operational_violations(violation_type);
CREATE INDEX IF NOT EXISTS idx_operational_violations_unresolved ON operational_violations(organization_id, external_system, resolved_at) WHERE resolved_at IS NULL;

ALTER TABLE operational_violations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org operational_violations" ON operational_violations FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 2: FINALITY MONOTONICITY ENFORCEMENT ==========
-- Function to check finality transition validity
CREATE OR REPLACE FUNCTION check_finality_transition(
  old_finality TEXT,
  new_finality TEXT
) RETURNS BOOLEAN AS $$
BEGIN
  -- Allowed transitions: soft → firm → irreversible
  -- Forbidden: any downgrade
  IF old_finality IS NULL THEN
    RETURN TRUE; -- New record, any finality allowed
  END IF;
  
  IF old_finality = 'soft' AND new_finality IN ('firm', 'irreversible') THEN
    RETURN TRUE;
  END IF;
  
  IF old_finality = 'firm' AND new_finality = 'irreversible' THEN
    RETURN TRUE;
  END IF;
  
  IF old_finality = new_finality THEN
    RETURN TRUE; -- Same level is allowed (idempotent updates)
  END IF;
  
  -- All other cases are downgrades → forbidden
  RETURN FALSE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Trigger function to enforce finality monotonicity on UPDATE
CREATE OR REPLACE FUNCTION enforce_finality_monotonicity()
RETURNS TRIGGER AS $$
DECLARE
  old_finality TEXT;
  new_finality TEXT;
BEGIN
  old_finality := OLD.finality_level;
  new_finality := NEW.finality_level;
  
  IF NOT check_finality_transition(old_finality, new_finality) THEN
    -- Log violation
    INSERT INTO operational_violations (
      organization_id,
      external_system,
      violation_type,
      violation_reason,
      subject_type,
      subject_fingerprint,
      conflict_basis,
      escalation_level
    ) VALUES (
      NEW.org_a_id,
      'settlement_engine',
      'finality_downgrade_attempt',
      format('Attempted finality downgrade: %s → %s', old_finality, new_finality),
      NEW.subject_type,
      NEW.subject_fingerprint,
      NEW.authoritative_state_id,
      'gate_mode'
    );
    
    -- Reject the update
    RAISE EXCEPTION 'invalid_finality_transition: Cannot downgrade finality from % to %', old_finality, new_finality;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_enforce_finality_monotonicity ON settlement_records;
CREATE TRIGGER trigger_enforce_finality_monotonicity
  BEFORE UPDATE ON settlement_records
  FOR EACH ROW
  WHEN (OLD.finality_level IS DISTINCT FROM NEW.finality_level)
  EXECUTE FUNCTION enforce_finality_monotonicity();

-- ========== SECTION 3: IDEMPOTENCY TRACKING ==========
CREATE TABLE IF NOT EXISTS idempotency_keys (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  key_hash TEXT NOT NULL UNIQUE, -- SHA256 hash of idempotency key
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL, -- 'pre-check' | 'delegate-execute' | etc.
  response_body JSONB NOT NULL,
  response_status INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '2 minutes')
);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_hash ON idempotency_keys(key_hash);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_expires ON idempotency_keys(expires_at);
CREATE INDEX IF NOT EXISTS idx_idempotency_keys_org ON idempotency_keys(organization_id);

-- Cleanup expired keys (run periodically)
CREATE OR REPLACE FUNCTION cleanup_expired_idempotency_keys()
RETURNS void AS $$
BEGIN
  DELETE FROM idempotency_keys WHERE expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org idempotency_keys" ON idempotency_keys FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 4: OBSERVABILITY METRICS ==========
CREATE TABLE IF NOT EXISTS protocol_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  metric_name TEXT NOT NULL,
  metric_value BIGINT NOT NULL DEFAULT 0,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT,
  window_start TIMESTAMPTZ NOT NULL DEFAULT DATE_TRUNC('day', NOW()),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_protocol_metrics_unique ON protocol_metrics(
  metric_name, organization_id, COALESCE(external_system, ''), window_start
);

CREATE INDEX IF NOT EXISTS idx_protocol_metrics_name ON protocol_metrics(metric_name, window_start);

ALTER TABLE protocol_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org protocol_metrics" ON protocol_metrics FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);



-- ============================================

-- Migration: 148_assumption_engine.sql
-- ASSUMPTION ENGINE — Network Default Behavior Layer
-- Makes it irrational for external systems to implement their own workflows.
-- ExecutionOS transitions from verifier to executor.

-- ========== SECTION 1: ASSUMABLE OUTCOMES ==========
-- assumed_state is computed from settlement finality (irreversible = true)

-- ========== SECTION 2: SKIP EXECUTION CONTRACT ==========
-- X-ExecutionOS-Skip-Execution header (computed in application layer)

-- ========== SECTION 3: NEGATIVE WORK DETECTION ==========
-- Add redundant_execution to operational_violations violation_type
ALTER TABLE operational_violations DROP CONSTRAINT IF EXISTS operational_violations_violation_type_check;
ALTER TABLE operational_violations ADD CONSTRAINT operational_violations_violation_type_check
  CHECK (violation_type IN (
    'invalid_finality_transition',
    'contradiction_ignored',
    'manual_action_after_deny',
    'bypass_executionos',
    'finality_downgrade_attempt',
    'duplicate_execution',
    'idempotency_violation',
    'redundant_execution'
  ));

-- ========== SECTION 4: DEFAULT HANDOFF MODE ==========
-- Add 'native' to delegated_workflows execution_mode
ALTER TABLE delegated_workflows DROP CONSTRAINT IF EXISTS delegated_workflows_execution_mode_check;
ALTER TABLE delegated_workflows ADD CONSTRAINT delegated_workflows_execution_mode_check
  CHECK (execution_mode IN ('assist', 'execute', 'enforce', 'native'));

-- Track metrics for native mode upgrade
CREATE TABLE IF NOT EXISTS workflow_assumption_metrics (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  irreversible_settlements_7d INTEGER NOT NULL DEFAULT 0,
  contradiction_rate_7d DECIMAL(5, 4) NOT NULL DEFAULT 0,
  redundant_executions_7d INTEGER NOT NULL DEFAULT 0,
  fast_path_usage_7d INTEGER NOT NULL DEFAULT 0,
  should_upgrade_to_native BOOLEAN NOT NULL DEFAULT false,
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_workflow_assumption_metrics_org ON workflow_assumption_metrics(organization_id);
CREATE INDEX IF NOT EXISTS idx_workflow_assumption_metrics_system ON workflow_assumption_metrics(external_system, workflow_name);
CREATE INDEX IF NOT EXISTS idx_workflow_assumption_metrics_upgrade ON workflow_assumption_metrics(should_upgrade_to_native) WHERE should_upgrade_to_native = true;

ALTER TABLE workflow_assumption_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org workflow_assumption_metrics" ON workflow_assumption_metrics FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 5: ADAPTIVE AUTHORITY ==========
-- Add authority_stage to workflow_compliance_status
ALTER TABLE workflow_compliance_status
  ADD COLUMN IF NOT EXISTS authority_stage TEXT DEFAULT 'advisory' CHECK (authority_stage IN ('advisory', 'blocking', 'native'));

CREATE INDEX IF NOT EXISTS idx_workflow_compliance_authority_stage ON workflow_compliance_status(authority_stage);

-- ========== SECTION 6: PREDICTIVE ASSUMPTION ==========
CREATE TABLE IF NOT EXISTS predictive_assumptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  predicted_state TEXT NOT NULL,
  future_assumed_state BOOLEAN NOT NULL DEFAULT false,
  effective_at TIMESTAMPTZ NOT NULL,
  confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  basis_type TEXT NOT NULL CHECK (basis_type IN ('scheduled', 'guaranteed', 'confirmed', 'irreversible_settlement')),
  basis_reference_id TEXT, -- e.g. settlement_id, scheduled_event_id
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE(organization_id, subject_type, subject_fingerprint, predicted_state)
);

CREATE INDEX IF NOT EXISTS idx_predictive_assumptions_org ON predictive_assumptions(organization_id);
CREATE INDEX IF NOT EXISTS idx_predictive_assumptions_subject ON predictive_assumptions(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_predictive_assumptions_effective ON predictive_assumptions(effective_at) WHERE future_assumed_state = true;

ALTER TABLE predictive_assumptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org predictive_assumptions" ON predictive_assumptions FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 7: INTEGRATION SIMPLIFICATION SIGNAL ==========
-- Add code_eliminated_estimate to protocol_metrics
-- (metric_name already supports custom names, no schema change needed)

-- Track workflow complexity reduction
CREATE TABLE IF NOT EXISTS workflow_complexity_tracking (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  original_complexity_score INTEGER, -- Lines of logic / complexity metric
  current_complexity_score INTEGER,
  code_eliminated_estimate INTEGER NOT NULL DEFAULT 0,
  logic_replaced_by_executionos TEXT[], -- List of logic types replaced
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_workflow_complexity_org ON workflow_complexity_tracking(organization_id);
CREATE INDEX IF NOT EXISTS idx_workflow_complexity_system ON workflow_complexity_tracking(external_system, workflow_name);

ALTER TABLE workflow_complexity_tracking ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org workflow_complexity_tracking" ON workflow_complexity_tracking FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 8: HARD GUARANTEE ==========
-- Track assumption liability bindings
CREATE TABLE IF NOT EXISTS assumption_liability_bindings (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  settlement_id TEXT REFERENCES settlement_records(id) ON DELETE CASCADE,
  authoritative_state_id TEXT REFERENCES authoritative_states(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  assumed_state BOOLEAN NOT NULL DEFAULT false,
  liability_coverage_id TEXT, -- Reference to coverage that backs this assumption
  remediation_required BOOLEAN NOT NULL DEFAULT false,
  remediation_completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(settlement_id, authoritative_state_id)
);

CREATE INDEX IF NOT EXISTS idx_assumption_liability_settlement ON assumption_liability_bindings(settlement_id);
CREATE INDEX IF NOT EXISTS idx_assumption_liability_state ON assumption_liability_bindings(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_assumption_liability_org ON assumption_liability_bindings(organization_id);
CREATE INDEX IF NOT EXISTS idx_assumption_liability_remediation ON assumption_liability_bindings(remediation_required) WHERE remediation_required = true;

ALTER TABLE assumption_liability_bindings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org assumption_liability_bindings" ON assumption_liability_bindings FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Trigger to update updated_at
CREATE TRIGGER update_workflow_assumption_metrics_updated_at
  BEFORE UPDATE ON workflow_assumption_metrics
  FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();

CREATE TRIGGER update_workflow_complexity_tracking_updated_at
  BEFORE UPDATE ON workflow_complexity_tracking
  FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 149_derived_reality.sql
-- DERIVED REALITY LAYER — System-of-Reality
-- ExecutionOS becomes the source from which other systems derive their own database state.

-- ========== SECTION 1: AUTHORITATIVE MIRROR STATE ==========
CREATE TABLE IF NOT EXISTS derived_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  derived_state TEXT NOT NULL, -- ticket_closed, invoice_paid, access_revoked, subscription_cancelled, refund_completed
  authoritative_state_id TEXT NOT NULL REFERENCES authoritative_states(id) ON DELETE CASCADE,
  settlement_id TEXT REFERENCES settlement_records(id) ON DELETE SET NULL,
  finality_level TEXT NOT NULL CHECK (finality_level IN ('soft', 'firm', 'irreversible')),
  assumed_state BOOLEAN NOT NULL DEFAULT false,
  authority_stage TEXT NOT NULL DEFAULT 'advisory' CHECK (authority_stage IN ('advisory', 'blocking', 'native')),
  authoritative_proof JSONB NOT NULL DEFAULT '{}',
  confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  origin TEXT NOT NULL DEFAULT 'observed' CHECK (origin IN ('observed', 'inferred', 'enforced', 'settled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, subject_type, subject_fingerprint, derived_state)
);

CREATE INDEX IF NOT EXISTS idx_derived_states_org ON derived_states(organization_id);
CREATE INDEX IF NOT EXISTS idx_derived_states_system ON derived_states(external_system, subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_derived_states_authoritative ON derived_states(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_derived_states_settlement ON derived_states(settlement_id);
CREATE INDEX IF NOT EXISTS idx_derived_states_finality ON derived_states(finality_level) WHERE finality_level = 'irreversible';
CREATE INDEX IF NOT EXISTS idx_derived_states_origin ON derived_states(origin);

ALTER TABLE derived_states ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org derived_states" ON derived_states FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 2: STATE SUBSCRIPTION CHANNEL ==========
CREATE TABLE IF NOT EXISTS state_subscriptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  connection_id TEXT NOT NULL UNIQUE, -- SSE/WebSocket connection identifier
  subscription_filters JSONB NOT NULL DEFAULT '{}', -- { subject_types: [], states: [], finality_levels: [] }
  active BOOLEAN NOT NULL DEFAULT true,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE(organization_id, external_system, connection_id)
);

CREATE INDEX IF NOT EXISTS idx_state_subscriptions_org ON state_subscriptions(organization_id);
CREATE INDEX IF NOT EXISTS idx_state_subscriptions_system ON state_subscriptions(external_system);
CREATE INDEX IF NOT EXISTS idx_state_subscriptions_active ON state_subscriptions(active) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_state_subscriptions_heartbeat ON state_subscriptions(last_heartbeat_at);

ALTER TABLE state_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org state_subscriptions" ON state_subscriptions FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 4: STATE CONVERGENCE GUARANTEE ==========
CREATE TABLE IF NOT EXISTS state_divergences (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  authoritative_state TEXT NOT NULL,
  external_state TEXT NOT NULL, -- What external system believes
  divergence_type TEXT NOT NULL CHECK (divergence_type IN ('state_mismatch', 'finality_mismatch', 'timing_mismatch', 'origin_mismatch')),
  resolution_status TEXT NOT NULL DEFAULT 'pending' CHECK (resolution_status IN ('pending', 'reconciling', 'resolved', 'escalated')),
  resolution_action TEXT, -- 'update_external', 'revert_external', 'create_settlement', 'escalate'
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_state_divergences_org ON state_divergences(organization_id);
CREATE INDEX IF NOT EXISTS idx_state_divergences_system ON state_divergences(external_system);
CREATE INDEX IF NOT EXISTS idx_state_divergences_status ON state_divergences(resolution_status) WHERE resolution_status = 'pending';
CREATE INDEX IF NOT EXISTS idx_state_divergences_subject ON state_divergences(subject_type, subject_fingerprint);

ALTER TABLE state_divergences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org state_divergences" ON state_divergences FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 6: PASSIVE SYSTEM MODE ==========
ALTER TABLE operational_preferences
  ADD COLUMN IF NOT EXISTS system_mode TEXT DEFAULT 'active' CHECK (system_mode IN ('active', 'passive'));

CREATE INDEX IF NOT EXISTS idx_operational_preferences_mode ON operational_preferences(system_mode) WHERE system_mode = 'passive';

-- ========== SECTION 7: MULTI-SYSTEM CONSISTENCY ==========
CREATE TABLE IF NOT EXISTS distributed_state_transitions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  transaction_id TEXT NOT NULL UNIQUE, -- Distributed transaction identifier
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  target_state TEXT NOT NULL,
  participating_systems TEXT[] NOT NULL, -- ['ticket_system', 'billing_system', 'identity_system']
  transition_status TEXT NOT NULL DEFAULT 'pending' CHECK (transition_status IN ('pending', 'prepared', 'committed', 'aborted')),
  prepared_at TIMESTAMPTZ,
  committed_at TIMESTAMPTZ,
  aborted_at TIMESTAMPTZ,
  abort_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type, subject_fingerprint, target_state)
);

CREATE INDEX IF NOT EXISTS idx_distributed_transitions_org ON distributed_state_transitions(organization_id);
CREATE INDEX IF NOT EXISTS idx_distributed_transitions_transaction ON distributed_state_transitions(transaction_id);
CREATE INDEX IF NOT EXISTS idx_distributed_transitions_status ON distributed_state_transitions(transition_status) WHERE transition_status IN ('pending', 'prepared');
CREATE INDEX IF NOT EXISTS idx_distributed_transitions_subject ON distributed_state_transitions(subject_type, subject_fingerprint);

ALTER TABLE distributed_state_transitions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org distributed_state_transitions" ON distributed_state_transitions FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- Track per-system participation in distributed transactions
CREATE TABLE IF NOT EXISTS distributed_transaction_participants (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  transaction_id TEXT NOT NULL REFERENCES distributed_state_transitions(transaction_id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  participant_status TEXT NOT NULL DEFAULT 'pending' CHECK (participant_status IN ('pending', 'prepared', 'committed', 'aborted')),
  prepared_at TIMESTAMPTZ,
  committed_at TIMESTAMPTZ,
  aborted_at TIMESTAMPTZ,
  UNIQUE(transaction_id, external_system)
);

CREATE INDEX IF NOT EXISTS idx_transaction_participants_transaction ON distributed_transaction_participants(transaction_id);
CREATE INDEX IF NOT EXISTS idx_transaction_participants_system ON distributed_transaction_participants(external_system);
CREATE INDEX IF NOT EXISTS idx_transaction_participants_status ON distributed_transaction_participants(participant_status) WHERE participant_status IN ('pending', 'prepared');

ALTER TABLE distributed_transaction_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org distributed_transaction_participants" ON distributed_transaction_participants FOR ALL USING (
  transaction_id IN (SELECT transaction_id FROM distributed_state_transitions WHERE organization_id IN (SELECT id FROM organizations WHERE id = organization_id))
);

-- Triggers
CREATE TRIGGER update_derived_states_updated_at
  BEFORE UPDATE ON derived_states
  FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 150_coordination_gravity.sql
-- COORDINATION GRAVITY LAYER
-- Makes systems that are not connected to ExecutionOS operationally expensive to interact with.
-- ExecutionOS becomes the default operational coordination layer through economic incentives.

-- ========== SECTION 1: PARTICIPATION CLASS ==========
CREATE TABLE IF NOT EXISTS participation_classes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  participant_class TEXT NOT NULL CHECK (participant_class IN ('native', 'connected', 'unverified', 'adversarial')),
  classification_reason TEXT NOT NULL,
  classification_basis JSONB NOT NULL DEFAULT '{}',
  classified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE(organization_id)
);

CREATE INDEX IF NOT EXISTS idx_participation_classes_org ON participation_classes(organization_id);
CREATE INDEX IF NOT EXISTS idx_participation_classes_class ON participation_classes(participant_class);
CREATE INDEX IF NOT EXISTS idx_participation_classes_expires ON participation_classes(expires_at) WHERE expires_at IS NOT NULL;

ALTER TABLE participation_classes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org participation_classes" ON participation_classes FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 2: OPERATIONAL COST SIGNAL ==========
-- Computed dynamically, no table needed (included in responses)

-- ========== SECTION 3: TRUST ROUTING ==========
CREATE TABLE IF NOT EXISTS counterparty_compatibility (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  compatibility_score DECIMAL(5, 4) NOT NULL DEFAULT 0.5 CHECK (compatibility_score >= 0 AND compatibility_score <= 1),
  shared_settlement_success_rate DECIMAL(5, 4) NOT NULL DEFAULT 0,
  assumed_state_reliability DECIMAL(5, 4) NOT NULL DEFAULT 0,
  contradiction_rate DECIMAL(5, 4) NOT NULL DEFAULT 0,
  integration_stage_match BOOLEAN NOT NULL DEFAULT false,
  interaction_count INTEGER NOT NULL DEFAULT 0,
  last_interaction_at TIMESTAMPTZ,
  calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_id)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_org_a ON counterparty_compatibility(org_a_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_org_b ON counterparty_compatibility(org_b_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_score ON counterparty_compatibility(compatibility_score DESC);

ALTER TABLE counterparty_compatibility ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org counterparty_compatibility" ON counterparty_compatibility FOR ALL USING (
  org_a_id IN (SELECT id FROM organizations WHERE id = org_a_id)
  OR org_b_id IN (SELECT id FROM organizations WHERE id = org_b_id)
);

-- ========== SECTION 4: NETWORK PRIORITY ==========
-- Handled in application logic (faster finality, earlier assumptions for native)

-- ========== SECTION 5: INTERACTION TAX ==========
-- Handled in application logic (more verification classes, slower finality for unverified)

-- ========== SECTION 6: MARKET MEMORY ==========
CREATE TABLE IF NOT EXISTS operational_reputation (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  reputation_score DECIMAL(5, 4) NOT NULL DEFAULT 0.5 CHECK (reputation_score >= 0 AND reputation_score <= 1),
  settlement_reliability DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  assumption_accuracy DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  contradiction_frequency DECIMAL(5, 4) NOT NULL DEFAULT 0,
  divergence_resolution_rate DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  network_participation_level TEXT NOT NULL DEFAULT 'unverified' CHECK (network_participation_level IN ('native', 'connected', 'unverified', 'adversarial')),
  total_interactions INTEGER NOT NULL DEFAULT 0,
  successful_interactions INTEGER NOT NULL DEFAULT 0,
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id)
);

CREATE INDEX IF NOT EXISTS idx_operational_reputation_org ON operational_reputation(organization_id);
CREATE INDEX IF NOT EXISTS idx_operational_reputation_score ON operational_reputation(reputation_score DESC);
CREATE INDEX IF NOT EXISTS idx_operational_reputation_participation ON operational_reputation(network_participation_level);

ALTER TABLE operational_reputation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view operational_reputation" ON operational_reputation FOR SELECT USING (true);
CREATE POLICY "Org operational_reputation" ON operational_reputation FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);



-- ============================================

-- Migration: 151_institutional_anchor.sql
-- INSTITUTIONAL ANCHOR LAYER
-- ExecutionOS events become referenced outside software systems, making them part of operational reality.
-- ExecutionOS records are relied upon even when the software is offline.

-- ========== SECTION 1: CANONICAL EVENT IDENTITY ==========
CREATE TABLE IF NOT EXISTS execution_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  execution_event_id TEXT NOT NULL UNIQUE, -- Globally unique, time-stable public identifier (e.g., 7F4A-92C1)
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  event_type TEXT NOT NULL, -- 'settlement_finalized', 'state_authorized', 'delegation_completed', etc.
  settlement_id TEXT REFERENCES settlement_records(id) ON DELETE SET NULL,
  authoritative_state_id TEXT REFERENCES authoritative_states(id) ON DELETE SET NULL,
  delegation_intent_id TEXT REFERENCES delegation_intents(id) ON DELETE SET NULL,
  finality_level TEXT NOT NULL CHECK (finality_level IN ('soft', 'firm', 'irreversible')),
  confidence DECIMAL(5, 4) NOT NULL DEFAULT 0.5,
  event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  event_hash TEXT NOT NULL, -- SHA256 hash of event payload for verification
  chain_proof JSONB, -- Blockchain or merkle tree proof for offline verification
  signed_payload TEXT, -- Signed JWT or cryptographic signature
  evidence_classification TEXT NOT NULL DEFAULT 'operational' CHECK (evidence_classification IN ('operational', 'financial', 'access_control', 'compliance')),
  retention_guarantee_years INTEGER NOT NULL DEFAULT 7, -- Retention period based on classification
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(execution_event_id)
);

CREATE INDEX IF NOT EXISTS idx_execution_events_event_id ON execution_events(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_execution_events_org ON execution_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_execution_events_subject ON execution_events(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_execution_events_settlement ON execution_events(settlement_id);
CREATE INDEX IF NOT EXISTS idx_execution_events_state ON execution_events(authoritative_state_id);
CREATE INDEX IF NOT EXISTS idx_execution_events_classification ON execution_events(evidence_classification);
CREATE INDEX IF NOT EXISTS idx_execution_events_timestamp ON execution_events(event_timestamp);

ALTER TABLE execution_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view execution_events" ON execution_events FOR SELECT USING (true);
CREATE POLICY "Org execution_events" ON execution_events FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 3: EXTERNAL REFERENCE MODE ==========
-- execution_reference field added to responses (application layer)

-- ========== SECTION 5: RECORD LINKING ==========
CREATE TABLE IF NOT EXISTS linked_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  execution_event_id TEXT NOT NULL REFERENCES execution_events(execution_event_id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  local_record_id TEXT NOT NULL, -- External system's internal ID
  record_type TEXT NOT NULL, -- 'ticket', 'invoice', 'access_grant', 'compliance_action'
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, local_record_id, execution_event_id)
);

CREATE INDEX IF NOT EXISTS idx_linked_records_event ON linked_records(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_linked_records_org ON linked_records(organization_id);
CREATE INDEX IF NOT EXISTS idx_linked_records_system ON linked_records(external_system, local_record_id);
CREATE INDEX IF NOT EXISTS idx_linked_records_type ON linked_records(record_type);

ALTER TABLE linked_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view linked_records" ON linked_records FOR SELECT USING (true);
CREATE POLICY "Org linked_records" ON linked_records FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 6: LEGAL EVIDENCE MODE ==========
-- Evidence classification and retention already in execution_events table

-- Retention policy based on classification
CREATE OR REPLACE FUNCTION get_retention_years(classification TEXT) RETURNS INTEGER AS $$
BEGIN
  CASE classification
    WHEN 'operational' THEN RETURN 7;
    WHEN 'financial' THEN RETURN 10;
    WHEN 'access_control' THEN RETURN 5;
    WHEN 'compliance' THEN RETURN 15;
    ELSE RETURN 7;
  END CASE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to generate canonical event ID (time-stable, globally unique)
CREATE OR REPLACE FUNCTION generate_execution_event_id() RETURNS TEXT AS $$
DECLARE
  timestamp_part TEXT;
  random_part TEXT;
BEGIN
  -- Format: YYYYMMDD-HHMMSS-RRRR (timestamp + random)
  timestamp_part := TO_CHAR(NOW(), 'YYYYMMDD-HHMMSS');
  random_part := UPPER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 4));
  RETURN timestamp_part || '-' || random_part;
END;
$$ LANGUAGE plpgsql;



-- ============================================

-- Migration: 152_reliance_mandate.sql
-- RELIANCE MANDATE LAYER
-- External systems shift from verifying ExecutionOS events to being required to rely on them.
-- The system makes re-verification riskier than acceptance.

-- ========== SECTION 1: RELIANCE DECLARATION ==========
ALTER TABLE execution_events
  ADD COLUMN IF NOT EXISTS reliance_level TEXT NOT NULL DEFAULT 'advisory' CHECK (reliance_level IN ('advisory', 'safe_to_rely', 'must_rely')),
  ADD COLUMN IF NOT EXISTS reliance_window_expires_at TIMESTAMPTZ; -- SECTION 4: Safe acceptance window

CREATE INDEX IF NOT EXISTS idx_execution_events_reliance_level ON execution_events(reliance_level);
CREATE INDEX IF NOT EXISTS idx_execution_events_reliance_window ON execution_events(reliance_window_expires_at) WHERE reliance_window_expires_at IS NOT NULL;

-- ========== SECTION 3: DUPLICATE ACTION DETECTION ==========
-- Add counterfactual_execution to operational_violations violation_type
ALTER TABLE operational_violations DROP CONSTRAINT IF EXISTS operational_violations_violation_type_check;
ALTER TABLE operational_violations ADD CONSTRAINT operational_violations_violation_type_check
  CHECK (violation_type IN (
    'invalid_finality_transition',
    'contradiction_ignored',
    'manual_action_after_deny',
    'bypass_executionos',
    'finality_downgrade_attempt',
    'duplicate_execution',
    'idempotency_violation',
    'redundant_execution',
    'counterfactual_execution'
  ));

-- Track reliance violations for escalation
CREATE TABLE IF NOT EXISTS reliance_violations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  execution_event_id TEXT NOT NULL REFERENCES execution_events(execution_event_id) ON DELETE CASCADE,
  violation_type TEXT NOT NULL CHECK (violation_type IN ('counterfactual_execution', 'reliance_window_expired', 'must_rely_ignored')),
  action_performed TEXT NOT NULL, -- What action was performed despite must_rely
  reliance_level TEXT NOT NULL CHECK (reliance_level IN ('advisory', 'safe_to_rely', 'must_rely')),
  violation_count INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, execution_event_id, violation_type)
);

CREATE INDEX IF NOT EXISTS idx_reliance_violations_org ON reliance_violations(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_violations_system ON reliance_violations(external_system, workflow_name);
CREATE INDEX IF NOT EXISTS idx_reliance_violations_event ON reliance_violations(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_reliance_violations_type ON reliance_violations(violation_type);

ALTER TABLE reliance_violations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org reliance_violations" ON reliance_violations FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

-- ========== SECTION 5: AUTOMATIC RELIANCE ESCALATION ==========
-- Add native_required to delegated_workflows execution_mode
ALTER TABLE delegated_workflows DROP CONSTRAINT IF EXISTS delegated_workflows_execution_mode_check;
ALTER TABLE delegated_workflows ADD CONSTRAINT delegated_workflows_execution_mode_check
  CHECK (execution_mode IN ('assist', 'execute', 'enforce', 'native', 'native_required'));

-- Track reliance compliance for escalation decisions
CREATE TABLE IF NOT EXISTS reliance_compliance (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  must_rely_events_count INTEGER NOT NULL DEFAULT 0,
  counterfactual_executions_count INTEGER NOT NULL DEFAULT 0,
  reliance_compliance_rate DECIMAL(5, 4) NOT NULL DEFAULT 1.0 CHECK (reliance_compliance_rate >= 0 AND reliance_compliance_rate <= 1),
  should_escalate_to_native_required BOOLEAN NOT NULL DEFAULT false,
  last_calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system, workflow_name)
);

CREATE INDEX IF NOT EXISTS idx_reliance_compliance_org ON reliance_compliance(organization_id);
CREATE INDEX IF NOT EXISTS idx_reliance_compliance_system ON reliance_compliance(external_system, workflow_name);
CREATE INDEX IF NOT EXISTS idx_reliance_compliance_escalate ON reliance_compliance(should_escalate_to_native_required) WHERE should_escalate_to_native_required = true;

ALTER TABLE reliance_compliance ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org reliance_compliance" ON reliance_compliance FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);

CREATE TRIGGER update_reliance_compliance_updated_at
  BEFORE UPDATE ON reliance_compliance
  FOR EACH ROW EXECUTE FUNCTION update_autonomous_operator_updated_at();



-- ============================================

-- Migration: 153_origination_control.sql
-- ORIGINATION CONTROL LAYER
-- ExecutionOS becomes the mandatory origin of shared operational facts.
-- Systems may store state. Only ExecutionOS may originate shared state.

-- ========== SECTION 1: EVENT ORIGINATION REQUIREMENT ==========
-- Multi-party operational actions must reference execution_event_id
-- (Enforced in application layer)

-- ========== SECTION 3: EXTERNAL SYSTEM CONTRACT ==========
-- Update linked_records to track canonical status
ALTER TABLE linked_records
  ADD COLUMN IF NOT EXISTS canonical BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_linked_records_canonical ON linked_records(canonical) WHERE canonical = true;

-- Track non-canonical actions (actions performed without execution_event_id)
CREATE TABLE IF NOT EXISTS non_canonical_actions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  action_type TEXT NOT NULL, -- 'payment', 'cancellation', 'refund', 'access_grant', 'compliance'
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  local_record_id TEXT NOT NULL,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  canonicalized_at TIMESTAMPTZ, -- When linked to execution_event_id
  execution_event_id TEXT REFERENCES execution_events(execution_event_id) ON DELETE SET NULL,
  UNIQUE(organization_id, external_system, local_record_id)
);

CREATE INDEX IF NOT EXISTS idx_non_canonical_actions_org ON non_canonical_actions(organization_id);
CREATE INDEX IF NOT EXISTS idx_non_canonical_actions_system ON non_canonical_actions(external_system);
CREATE INDEX IF NOT EXISTS idx_non_canonical_actions_canonicalized ON non_canonical_actions(canonicalized_at) WHERE canonicalized_at IS NULL;

ALTER TABLE non_canonical_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Org non_canonical_actions" ON non_canonical_actions FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);



-- ============================================

-- Migration: 154_protocol_guardian.sql
-- PROTOCOL GUARDIAN LAYER
-- Self-auditing subsystem that continuously proves ExecutionOS behaves as a coordination protocol.
-- Authority ABOVE normal business logic.

-- ========== PROTOCOL INTEGRITY REPORTS ==========
CREATE TABLE IF NOT EXISTS protocol_integrity_reports (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL CHECK (status IN ('healthy', 'degraded', 'unsafe', 'halted')),
  breach_count INTEGER NOT NULL DEFAULT 0,
  highest_severity TEXT NOT NULL CHECK (highest_severity IN ('info', 'warning', 'critical', 'fatal')),
  report_json JSONB NOT NULL DEFAULT '{}',
  created_by_context TEXT NOT NULL CHECK (created_by_context IN ('cron', 'deploy', 'migration')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_protocol_reports_status ON protocol_integrity_reports(status);
CREATE INDEX IF NOT EXISTS idx_protocol_reports_checked ON protocol_integrity_reports(checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_protocol_reports_context ON protocol_integrity_reports(created_by_context);

-- ========== SYSTEM PROTOCOL MODE ==========
-- Single row table tracking current protocol safety mode
CREATE TABLE IF NOT EXISTS system_protocol_mode (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  mode TEXT NOT NULL DEFAULT 'normal' CHECK (mode IN ('normal', 'degraded', 'unsafe', 'halted')),
  reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT singleton CHECK (id = 'singleton')
);

-- Initialize singleton row
INSERT INTO system_protocol_mode (id, mode, reason, updated_at)
VALUES ('singleton', 'normal', 'Initial state', NOW())
ON CONFLICT (id) DO NOTHING;

-- Trigger to update updated_at
CREATE TRIGGER update_system_protocol_mode_updated_at
  BEFORE UPDATE ON system_protocol_mode
  FOR EACH ROW
  EXECUTE FUNCTION update_autonomous_operator_updated_at();

-- RLS
ALTER TABLE protocol_integrity_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_protocol_mode ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System protocol_reports" ON protocol_integrity_reports FOR SELECT USING (true);
CREATE POLICY "System protocol_mode" ON system_protocol_mode FOR SELECT USING (true);
CREATE POLICY "System protocol_mode_update" ON system_protocol_mode FOR UPDATE USING (true);



-- ============================================

-- Migration: 155_protocol_versioning.sql
-- GOVERNANCE LOCK LAYER — Protocol Versioning
-- Prevents silent weakening of constitutional guarantees.

-- ========== PROTOCOL VERSIONS ==========
CREATE TABLE IF NOT EXISTS protocol_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL, -- Semver format
  constitutional_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  activated_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('proposed', 'pending_activation', 'active', 'superseded', 'rejected')),
  activation_delay_hours INTEGER NOT NULL DEFAULT 72,
  proposed_by TEXT,
  notes TEXT,
  UNIQUE(version)
);

CREATE INDEX IF NOT EXISTS idx_protocol_versions_status ON protocol_versions(status);
CREATE INDEX IF NOT EXISTS idx_protocol_versions_hash ON protocol_versions(constitutional_hash);
CREATE INDEX IF NOT EXISTS idx_protocol_versions_created ON protocol_versions(created_at DESC);

-- ========== CONSTITUTIONAL RULES ==========
CREATE TABLE IF NOT EXISTS constitutional_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_key TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  hash TEXT NOT NULL,
  protected BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_constitutional_rules_key ON constitutional_rules(rule_key);
CREATE INDEX IF NOT EXISTS idx_constitutional_rules_protected ON constitutional_rules(protected) WHERE protected = true;

-- Insert initial constitutional rules
INSERT INTO constitutional_rules (rule_key, description, hash, protected) VALUES
  ('finality_rules', 'Finality may only increase: soft → firm → irreversible. Never backwards.', '', true),
  ('reliance_rules', 'Reliance levels: soft → advisory, firm → safe_to_rely, irreversible + coverage → must_rely', '', true),
  ('assumption_rules', 'assumed_state = true only when irreversible settlement exists. Requires liability guarantee.', '', true),
  ('canonical_origin_rules', 'Shared operational facts require execution_event_id + finality ≥ firm', '', true),
  ('ledger_rules', 'Evidence ledger is append-only. Hash chain must be valid.', '', true),
  ('derived_state_rules', 'Derived states must match authoritative state. ExecutionOS corrects divergences.', '', true),
  ('skip_execution_rules', 'X-ExecutionOS-Skip-Execution: true means external systems must not execute', '', true),
  ('authority_stage_rules', 'Authority stages: advisory → blocking → native. Cannot skip stages.', '', true)
ON CONFLICT (rule_key) DO NOTHING;

-- ========== SYSTEM PROTOCOL STATE ==========
CREATE TABLE IF NOT EXISTS system_protocol_state (
  id TEXT PRIMARY KEY DEFAULT 'singleton',
  current_version_id UUID REFERENCES protocol_versions(id) ON DELETE SET NULL,
  mode TEXT NOT NULL DEFAULT 'normal' CHECK (mode IN ('normal', 'pending_upgrade', 'frozen')),
  last_checked TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT singleton CHECK (id = 'singleton')
);

-- Initialize singleton row
INSERT INTO system_protocol_state (id, current_version_id, mode, last_checked)
VALUES ('singleton', NULL, 'normal', NOW())
ON CONFLICT (id) DO NOTHING;

-- Trigger for updated_at
CREATE TRIGGER update_constitutional_rules_updated_at
  BEFORE UPDATE ON constitutional_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_autonomous_operator_updated_at();

-- RLS
ALTER TABLE protocol_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE constitutional_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_protocol_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "System protocol_versions" ON protocol_versions FOR SELECT USING (true);
CREATE POLICY "System protocol_versions_manage" ON protocol_versions FOR ALL USING (true);
CREATE POLICY "System constitutional_rules" ON constitutional_rules FOR SELECT USING (true);
CREATE POLICY "System constitutional_rules_manage" ON constitutional_rules FOR ALL USING (true);
CREATE POLICY "System protocol_state" ON system_protocol_state FOR SELECT USING (true);
CREATE POLICY "System protocol_state_update" ON system_protocol_state FOR UPDATE USING (true);

-- ========== ADD VERSION_ID TO RECORDS ==========
-- Add version_id to settlement_records
ALTER TABLE settlement_records
  ADD COLUMN IF NOT EXISTS protocol_version_id UUID REFERENCES protocol_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_settlement_protocol_version ON settlement_records(protocol_version_id);

-- Add version_id to execution_events
ALTER TABLE execution_events
  ADD COLUMN IF NOT EXISTS protocol_version_id UUID REFERENCES protocol_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_execution_events_protocol_version ON execution_events(protocol_version_id);

-- Add version_id to evidence_ledger
ALTER TABLE evidence_ledger
  ADD COLUMN IF NOT EXISTS protocol_version_id UUID REFERENCES protocol_versions(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_evidence_ledger_protocol_version ON evidence_ledger(protocol_version_id);



-- ============================================

-- Migration: 156_expected_state_engine.sql
-- OPERATIONAL EXPECTATION ENGINE
-- ExecutionOS becomes a source of expectation, not just truth.
-- External systems can act before events happen based on predictions.

-- ========== EXPECTED STATES ==========
CREATE TABLE IF NOT EXISTS expected_states (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  predicted_state TEXT NOT NULL,
  confidence NUMERIC NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  expected_at TIMESTAMPTZ NOT NULL,
  basis JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  invalidated BOOLEAN NOT NULL DEFAULT false,
  realization_event_id UUID REFERENCES execution_events(id) ON DELETE SET NULL,
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  UNIQUE(subject_type, subject_fingerprint, expected_at)
);

CREATE INDEX IF NOT EXISTS idx_expected_states_subject ON expected_states(subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_expected_states_expected_at ON expected_states(expected_at) WHERE invalidated = false;
CREATE INDEX IF NOT EXISTS idx_expected_states_org ON expected_states(organization_id);
CREATE INDEX IF NOT EXISTS idx_expected_states_confidence ON expected_states(confidence) WHERE confidence > 0.8 AND invalidated = false;

-- ========== EXPECTATION OUTCOMES ==========
CREATE TABLE IF NOT EXISTS expectation_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expected_state_id UUID NOT NULL REFERENCES expected_states(id) ON DELETE CASCADE,
  outcome TEXT NOT NULL CHECK (outcome IN ('realized', 'diverged', 'cancelled')),
  actual_state TEXT,
  measured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delay_seconds INTEGER,
  confidence_error NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expectation_outcomes_state ON expectation_outcomes(expected_state_id);
CREATE INDEX IF NOT EXISTS idx_expectation_outcomes_outcome ON expectation_outcomes(outcome);
CREATE INDEX IF NOT EXISTS idx_expectation_outcomes_measured ON expectation_outcomes(measured_at);

-- ========== ORGANIZATION EXPECTATION ACCURACY ==========
CREATE TABLE IF NOT EXISTS organization_expectation_accuracy (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  rolling_accuracy NUMERIC NOT NULL DEFAULT 1.0 CHECK (rolling_accuracy >= 0 AND rolling_accuracy <= 1),
  last_7d NUMERIC NOT NULL DEFAULT 1.0 CHECK (last_7d >= 0 AND last_7d <= 1),
  last_30d NUMERIC NOT NULL DEFAULT 1.0 CHECK (last_30d >= 0 AND last_30d <= 1),
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  total_expectations INTEGER NOT NULL DEFAULT 0,
  realized_count INTEGER NOT NULL DEFAULT 0,
  diverged_count INTEGER NOT NULL DEFAULT 0,
  cancelled_count INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_org_expectation_accuracy_rolling ON organization_expectation_accuracy(rolling_accuracy);

-- ========== PREPARATION EVENTS ==========
CREATE TABLE IF NOT EXISTS preparation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  expected_state_id UUID NOT NULL REFERENCES expected_states(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  preparation_action TEXT NOT NULL,
  preparation_state JSONB NOT NULL DEFAULT '{}',
  prepared_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  realized_at TIMESTAMPTZ,
  reverted_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared', 'realized', 'reverted', 'diverged')),
  settlement_id UUID REFERENCES settlement_records(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_preparation_events_state ON preparation_events(expected_state_id);
CREATE INDEX IF NOT EXISTS idx_preparation_events_org ON preparation_events(organization_id);
CREATE INDEX IF NOT EXISTS idx_preparation_events_status ON preparation_events(status);
CREATE INDEX IF NOT EXISTS idx_preparation_events_prepared ON preparation_events(prepared_at);

-- RLS
ALTER TABLE expected_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE expectation_outcomes ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_expectation_accuracy ENABLE ROW LEVEL SECURITY;
ALTER TABLE preparation_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org expected_states" ON expected_states FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org expectation_outcomes" ON expectation_outcomes FOR ALL USING (
  expected_state_id IN (SELECT id FROM expected_states WHERE organization_id IN (SELECT id FROM organizations WHERE id = organization_id))
);
CREATE POLICY "Org expectation_accuracy" ON organization_expectation_accuracy FOR SELECT USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org preparation_events" ON preparation_events FOR ALL USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);



-- ============================================

-- Migration: 157_ecosystem_convergence.sql
-- ECOSYSTEM CONVERGENCE LAYER (ECL)
-- Forces ecosystem convergence through measurable operational economics.

-- ========== ENROLLMENT PACKS ==========
CREATE TABLE IF NOT EXISTS enrollment_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  counterparty_org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  payload_json JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ,
  UNIQUE(organization_id, counterparty_org_id)
);

CREATE INDEX IF NOT EXISTS idx_enrollment_packs_org ON enrollment_packs(organization_id);
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_counterparty ON enrollment_packs(counterparty_org_id);
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_created ON enrollment_packs(created_at DESC);

-- ========== CONVERGENCE POLICY HISTORY ==========
CREATE TABLE IF NOT EXISTS convergence_policy_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  workflow_name TEXT NOT NULL,
  old_policy JSONB,
  new_policy JSONB NOT NULL,
  reason_codes TEXT[] NOT NULL,
  metrics_digest JSONB,
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_convergence_policy_org ON convergence_policy_history(organization_id);
CREATE INDEX IF NOT EXISTS idx_convergence_policy_system ON convergence_policy_history(external_system);
CREATE INDEX IF NOT EXISTS idx_convergence_policy_effective ON convergence_policy_history(effective_at DESC);

-- Add new violation types for ECL
-- Update operational_violations violation_type constraint to include ECL types
ALTER TABLE operational_violations DROP CONSTRAINT IF EXISTS operational_violations_violation_type_check;
ALTER TABLE operational_violations ADD CONSTRAINT operational_violations_violation_type_check
  CHECK (violation_type IN (
    'invalid_finality_transition',
    'contradiction_ignored',
    'manual_action_after_deny',
    'bypass_executionos',
    'finality_downgrade_attempt',
    'duplicate_execution',
    'idempotency_violation',
    'redundant_execution',
    'counterfactual_execution',
    'noncompliant_native_required', -- ECL SECTION 6
    'adversarial_drift' -- ECL SECTION 8
  ));

-- RLS
ALTER TABLE enrollment_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE convergence_policy_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org enrollment_packs" ON enrollment_packs FOR SELECT USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);
CREATE POLICY "Org convergence_policy_history" ON convergence_policy_history FOR SELECT USING (
  organization_id IN (SELECT id FROM organizations WHERE id = organization_id)
);



-- ============================================

-- Migration: 157_proof_propagation_engine.sql
-- PROOF PROPAGATION ENGINE (PPE) — Migration
-- Makes ExecutionOS verification links appear automatically in external systems

-- ========== SECTION 1: PROOF TARGETS ==========
CREATE TABLE IF NOT EXISTS proof_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL CHECK (system_name IN ('jira', 'zendesk', 'slack', 'xero', 'okta', 'email', 'custom')),
  target_type TEXT NOT NULL, -- ticket, invoice, user, message, record
  target_fingerprint TEXT NOT NULL, -- external record id hashed or redacted
  config_ref TEXT, -- points to stored integration config/credential ref
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, system_name, target_type, target_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_proof_targets_org ON proof_targets(organization_id);
CREATE INDEX IF NOT EXISTS idx_proof_targets_system ON proof_targets(system_name);
CREATE INDEX IF NOT EXISTS idx_proof_targets_enabled ON proof_targets(enabled) WHERE enabled = true;

-- ========== SECTION 2: PROOF PUBLICATIONS ==========
CREATE TABLE IF NOT EXISTS proof_publications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_fingerprint TEXT NOT NULL,
  execution_event_id TEXT NOT NULL,
  publication_type TEXT NOT NULL CHECK (publication_type IN ('comment', 'field_update', 'attachment', 'message')),
  idempotency_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'skipped_idempotent')),
  last_error TEXT,
  external_receipt_id TEXT, -- external system's receipt/confirmation ID
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  sent_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proof_publications_org ON proof_publications(organization_id);
CREATE INDEX IF NOT EXISTS idx_proof_publications_status ON proof_publications(status) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS idx_proof_publications_event ON proof_publications(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_proof_publications_idempotency ON proof_publications(idempotency_key);

-- ========== SECTION 3: PROOF PUBLICATION RULES ==========
CREATE TABLE IF NOT EXISTS proof_publication_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  system_name TEXT NOT NULL,
  match_subject_types JSONB NOT NULL DEFAULT '[]'::jsonb, -- e.g. ["subscription","invoice","access"]
  match_states JSONB NOT NULL DEFAULT '[]'::jsonb, -- e.g. ["subscription_cancelled","invoice_paid"]
  min_finality TEXT NOT NULL CHECK (min_finality IN ('soft', 'firm', 'irreversible')),
  require_canonical BOOLEAN NOT NULL DEFAULT true,
  require_reliance TEXT CHECK (require_reliance IN ('advisory', 'safe_to_rely', 'must_rely')),
  publication_type TEXT NOT NULL CHECK (publication_type IN ('comment', 'field_update', 'attachment', 'message')),
  template_key TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proof_publication_rules_org ON proof_publication_rules(organization_id);
CREATE INDEX IF NOT EXISTS idx_proof_publication_rules_enabled ON proof_publication_rules(enabled) WHERE enabled = true;
CREATE INDEX IF NOT EXISTS idx_proof_publication_rules_system ON proof_publication_rules(system_name);

-- ========== SECTION 4: PROOF TEMPLATES ==========
CREATE TABLE IF NOT EXISTS proof_templates (
  template_key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body_md TEXT NOT NULL, -- must remain factual, no marketing
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed templates
INSERT INTO proof_templates (template_key, title, body_md) VALUES
  ('reference_only', 'Execution Reference', 'Execution reference: {execution_event_id}\nVerify: {verify_url}'),
  ('firm_notice', 'Finalized Outcome', 'This outcome is finalized (firm). Reference: {execution_event_id}\nVerify: {verify_url}'),
  ('irreversible_notice', 'Irreversible Outcome', 'This outcome is irreversible. Reference: {execution_event_id}\nVerify: {verify_url}')
ON CONFLICT (template_key) DO NOTHING;

-- RLS
ALTER TABLE proof_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_publication_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE proof_templates ENABLE ROW LEVEL SECURITY;

-- RLS Policies (organization-scoped)
CREATE POLICY proof_targets_org ON proof_targets
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY proof_publications_org ON proof_publications
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY proof_publication_rules_org ON proof_publication_rules
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY proof_templates_public ON proof_templates
  FOR SELECT USING (true); -- Templates are public



-- ============================================

-- Migration: 158_adoption_pack.sql
-- ADOPTION PACK — Deletion Scans Storage
-- Stores scan results for Proof-of-Deletion reports

CREATE TABLE IF NOT EXISTS deletion_scans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  external_system TEXT NOT NULL,
  cron_jobs JSONB DEFAULT '[]',
  polling_loops JSONB DEFAULT '[]',
  reconciliation_code JSONB DEFAULT '[]',
  workflow_engines JSONB DEFAULT '[]',
  retry_logic JSONB DEFAULT '[]',
  estimated_lines_removed INTEGER NOT NULL DEFAULT 0,
  files_to_delete TEXT[] DEFAULT '{}',
  replay_determinism_passed BOOLEAN DEFAULT false,
  idempotency_passed BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, external_system)
);

CREATE INDEX IF NOT EXISTS idx_deletion_scans_org_system 
ON deletion_scans(organization_id, external_system);

-- RLS
ALTER TABLE deletion_scans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Org members can view deletion scans"
  ON deletion_scans FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM organization_members
      WHERE organization_members.organization_id = deletion_scans.organization_id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "System can manage deletion scans"
  ON deletion_scans FOR ALL
  USING (true);



-- ============================================

-- Migration: 158_counterparty_enrollment_trigger.sql
-- COUNTERPARTY ENROLLMENT TRIGGER LAYER
-- Automatically prepares enrollment packages when external companies repeatedly encounter ExecutionOS proofs.

-- ========== SECTION 1: COUNTERPARTY ENCOUNTERS ==========
CREATE TABLE IF NOT EXISTS counterparty_encounters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  counterparty_fingerprint TEXT NOT NULL, -- Domain-level fingerprint (no PII)
  execution_event_id TEXT NOT NULL REFERENCES execution_events(execution_event_id) ON DELETE CASCADE,
  encounter_type TEXT NOT NULL CHECK (encounter_type IN ('verification_page', 'receipt_verified', 'proof_propagated')),
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  encounter_count INTEGER NOT NULL DEFAULT 1,
  irreversible_count INTEGER NOT NULL DEFAULT 0,
  conflict_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, counterparty_fingerprint, execution_event_id, encounter_type)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_encounters_org ON counterparty_encounters(organization_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_encounters_fingerprint ON counterparty_encounters(counterparty_fingerprint);
CREATE INDEX IF NOT EXISTS idx_counterparty_encounters_event ON counterparty_encounters(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_encounters_last_seen ON counterparty_encounters(last_seen_at DESC);

-- ========== SECTION 2: COUNTERPARTY READINESS ==========
CREATE TABLE IF NOT EXISTS counterparty_readiness (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  counterparty_fingerprint TEXT NOT NULL,
  readiness_score INTEGER NOT NULL DEFAULT 0,
  readiness_threshold INTEGER NOT NULL DEFAULT 25,
  is_ready BOOLEAN NOT NULL DEFAULT false,
  last_computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_readiness_org ON counterparty_readiness(organization_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_readiness_ready ON counterparty_readiness(is_ready) WHERE is_ready = true;
CREATE INDEX IF NOT EXISTS idx_counterparty_readiness_fingerprint ON counterparty_readiness(counterparty_fingerprint);

-- ========== SECTION 3: ENROLLMENT PACKS ==========
CREATE TABLE IF NOT EXISTS enrollment_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  counterparty_fingerprint TEXT NOT NULL,
  pack_content JSONB NOT NULL, -- Structured enrollment document
  pack_hash TEXT NOT NULL, -- SHA256 hash for idempotency
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  delivery_channel TEXT CHECK (delivery_channel IN ('adapter', 'verification_banner', 'compact_footer')),
  delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (delivery_status IN ('pending', 'delivered', 'failed')),
  last_delivery_attempt_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, counterparty_fingerprint, pack_hash)
);

CREATE INDEX IF NOT EXISTS idx_enrollment_packs_org ON enrollment_packs(organization_id);
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_fingerprint ON enrollment_packs(counterparty_fingerprint);
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_status ON enrollment_packs(delivery_status) WHERE delivery_status = 'pending';
CREATE INDEX IF NOT EXISTS idx_enrollment_packs_delivered ON enrollment_packs(delivered_at) WHERE delivered_at IS NOT NULL;

-- RLS
ALTER TABLE counterparty_encounters ENABLE ROW LEVEL SECURITY;
ALTER TABLE counterparty_readiness ENABLE ROW LEVEL SECURITY;
ALTER TABLE enrollment_packs ENABLE ROW LEVEL SECURITY;

-- RLS Policies (organization-scoped)
CREATE POLICY counterparty_encounters_org ON counterparty_encounters
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY counterparty_readiness_org ON counterparty_readiness
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY enrollment_packs_org ON enrollment_packs
  FOR ALL USING (organization_id IN (SELECT id FROM organization_members WHERE user_id = auth.uid()));



-- ============================================

-- Migration: 159_mutual_passive_negotiation.sql
-- MUTUAL PASSIVE NEGOTIATION LAYER (MPNL)
-- Read-side only trust layer for counterparty pairs with repeated irreversible outcomes.

-- ========== SECTION 1: COUNTERPARTY RELATIONSHIPS ==========
CREATE TABLE IF NOT EXISTS counterparty_relationships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_fingerprint TEXT NOT NULL, -- Domain-level fingerprint (no PII)
  shared_irreversible_count INTEGER NOT NULL DEFAULT 0,
  shared_conflict_resolutions INTEGER NOT NULL DEFAULT 0,
  contradiction_rate NUMERIC NOT NULL DEFAULT 0, -- conflicts / irreversible_count (0-1)
  last_shared_event_at TIMESTAMPTZ,
  trust_window_until TIMESTAMPTZ, -- NULL if not in trust window
  trust_mode TEXT NOT NULL DEFAULT 'none' CHECK (trust_mode IN ('none', 'provisional', 'mutual_passive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_relationships_org ON counterparty_relationships(org_a_id);
CREATE INDEX IF NOT EXISTS idx_counterparty_relationships_trust ON counterparty_relationships(org_a_id, trust_mode, trust_window_until) WHERE trust_mode = 'mutual_passive';
CREATE INDEX IF NOT EXISTS idx_counterparty_relationships_fingerprint ON counterparty_relationships(org_a_id, org_b_fingerprint);
CREATE INDEX IF NOT EXISTS idx_counterparty_relationships_window ON counterparty_relationships(trust_window_until) WHERE trust_window_until IS NOT NULL;

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_counterparty_relationships_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER counterparty_relationships_updated_at
  BEFORE UPDATE ON counterparty_relationships
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_relationships_updated_at();

-- RLS (internal service role only)
ALTER TABLE counterparty_relationships ENABLE ROW LEVEL SECURITY;

-- Service role can access (internal table)
CREATE POLICY counterparty_relationships_service ON counterparty_relationships
  FOR ALL USING (true); -- Service role bypasses RLS



-- ============================================

-- Migration: 160_reciprocal_mirror_benefit.sql
-- RECIPROCAL MIRROR BENEFIT (RMB) LAYER
-- Presentation-only layer showing neutral operational drag avoided.
-- Does not modify OperationalState, finality, canonical truth, or proof artifacts.

-- ========== SECTION 1: COUNTERPARTY BENEFIT ROLLUPS ==========
CREATE TABLE IF NOT EXISTS counterparty_benefit_rollups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_a_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  org_b_fingerprint TEXT NOT NULL, -- Domain-level fingerprint (no PII)
  window_days INTEGER NOT NULL DEFAULT 30,
  irreversible_events INTEGER NOT NULL DEFAULT 0,
  must_rely_events INTEGER NOT NULL DEFAULT 0,
  conflict_events INTEGER NOT NULL DEFAULT 0,
  receipt_verifications INTEGER NOT NULL DEFAULT 0,
  proof_page_opens INTEGER NOT NULL DEFAULT 0,
  proof_publications INTEGER NOT NULL DEFAULT 0,
  counterfactual_executions INTEGER NOT NULL DEFAULT 0,
  estimated_manual_checks_avoided INTEGER NOT NULL DEFAULT 0,
  estimated_followups_avoided INTEGER NOT NULL DEFAULT 0,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_fingerprint, window_days)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_benefit_rollups_org ON counterparty_benefit_rollups(org_a_id, org_b_fingerprint);
CREATE INDEX IF NOT EXISTS idx_counterparty_benefit_rollups_computed ON counterparty_benefit_rollups(computed_at);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_counterparty_benefit_rollups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER counterparty_benefit_rollups_updated_at
  BEFORE UPDATE ON counterparty_benefit_rollups
  FOR EACH ROW
  EXECUTE FUNCTION update_counterparty_benefit_rollups_updated_at();

-- RLS (internal service role only)
ALTER TABLE counterparty_benefit_rollups ENABLE ROW LEVEL SECURITY;

-- Service role can access (internal table)
CREATE POLICY counterparty_benefit_rollups_service ON counterparty_benefit_rollups
  FOR ALL USING (true); -- Service role bypasses RLS



-- ============================================

-- Migration: 161_apn_ambient_proof_nudge.sql
-- AMBIENT PROOF NUDGE (APN) LAYER
-- Presentation-only nudge appearing in operational surfaces when manual follow-up verification is irrational.
-- Does not modify OperationalState, finality, canonical truth, or proof artifacts.

-- ========== SECTION 1: EXTEND COUNTERPARTY BENEFIT ROLLUPS ==========
ALTER TABLE counterparty_benefit_rollups
  ADD COLUMN IF NOT EXISTS finalized_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS must_rely_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS irreversible_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS conflict_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS counterfactual_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS apn_eligible BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS apn_reason_code TEXT,
  ADD COLUMN IF NOT EXISTS apn_line TEXT,
  ADD COLUMN IF NOT EXISTS apn_copy_version INTEGER NOT NULL DEFAULT 1;

-- Indexes for APN queries
CREATE INDEX IF NOT EXISTS idx_counterparty_benefit_rollups_apn_eligible ON counterparty_benefit_rollups(apn_eligible, computed_at DESC) WHERE apn_eligible = true;
CREATE INDEX IF NOT EXISTS idx_counterparty_benefit_rollups_org_computed ON counterparty_benefit_rollups(org_a_id, org_b_fingerprint, computed_at DESC);



-- ============================================

-- Migration: 162_zero_touch_execution_connectors.sql
-- ZERO-TOUCH EXECUTION CONNECTORS
-- Organization-scoped connectors for automatic execution after one-time connection (OAuth/API key)
-- No credential stuffing, no bypassing MFA/CAPTCHA, only official APIs and user-consented sessions

-- ========== SECTION 1: ORGANIZATION CONNECTIONS ==========
CREATE TABLE IF NOT EXISTS org_connections (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  system_name TEXT NOT NULL CHECK (system_name IN ('jira', 'zendesk', 'slack', 'xero', 'okta', 'google', 'microsoft', 'stripe', 'custom')),
  auth_type TEXT NOT NULL CHECK (auth_type IN ('oauth', 'api_key', 'webhook_only')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'needs_reauth', 'error')),
  scopes_json JSONB DEFAULT '[]'::JSONB,
  metadata JSONB DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ,
  UNIQUE(organization_id, system_name)
);

CREATE INDEX IF NOT EXISTS idx_org_connections_org ON org_connections(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_connections_system ON org_connections(system_name);
CREATE INDEX IF NOT EXISTS idx_org_connections_status ON org_connections(status) WHERE status = 'active';

-- RLS: Service role only (re-runnable)
ALTER TABLE org_connections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only org_connections" ON org_connections;
CREATE POLICY "Service role only org_connections"
  ON org_connections FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== SECTION 2: CONNECTION SECRETS (ENCRYPTED) ==========
CREATE TABLE IF NOT EXISTS connection_secrets (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  encrypted_blob BYTEA NOT NULL, -- AES-256-GCM encrypted: ciphertext + nonce + tag
  key_version INTEGER NOT NULL DEFAULT 1,
  associated_data_hash TEXT NOT NULL, -- Hash of orgId + systemName + connectionId for AEAD binding
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connection_secrets_connection ON connection_secrets(connection_id);
CREATE INDEX IF NOT EXISTS idx_connection_secrets_key_version ON connection_secrets(key_version);

-- RLS: Service role only (re-runnable)
ALTER TABLE connection_secrets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connection_secrets" ON connection_secrets;
CREATE POLICY "Service role only connection_secrets"
  ON connection_secrets FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== SECTION 3: CONNECTOR EVENTS (AUDIT LOG) ==========
CREATE TABLE IF NOT EXISTS connector_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('connected', 'disconnected', 'reauth_required', 'action_executed', 'action_failed', 'token_refreshed', 'error')),
  detail_json JSONB DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connector_events_connection ON connector_events(connection_id);
CREATE INDEX IF NOT EXISTS idx_connector_events_type ON connector_events(event_type);
CREATE INDEX IF NOT EXISTS idx_connector_events_created ON connector_events(created_at DESC);

-- RLS: Service role only (re-runnable)
ALTER TABLE connector_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_events" ON connector_events;
CREATE POLICY "Service role only connector_events"
  ON connector_events FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== SECTION 4: CONNECTOR ACTION RECORDS (IDEMPOTENCY) ==========
-- Zero-touch connectors only. CAL/migration 137 owns adapter_action_records; do not touch it.
CREATE TABLE IF NOT EXISTS connector_action_records (
  id BIGSERIAL PRIMARY KEY,
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  execution_event_id TEXT NULL,
  receipt_hash TEXT NULL,
  action_key TEXT NOT NULL,
  external_record_id TEXT NULL,
  outcome TEXT NOT NULL DEFAULT 'completed' CHECK (outcome IN ('completed', 'skipped_idempotent', 'failed')),
  detail_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (connection_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_connector_action_records_connection_created ON connector_action_records(connection_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_connector_action_records_idempotency ON connector_action_records(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_connector_action_records_execution_event ON connector_action_records(execution_event_id) WHERE execution_event_id IS NOT NULL;

-- RLS: Service role only (re-runnable: drop then create)
ALTER TABLE connector_action_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_action_records" ON connector_action_records;
CREATE POLICY "Service role only connector_action_records"
  ON connector_action_records FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- ========== SECTION 5: OAUTH STATE STORAGE ==========
CREATE TABLE IF NOT EXISTS connector_oauth_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  state_token TEXT NOT NULL UNIQUE,
  organization_id UUID NOT NULL,
  system_name TEXT NOT NULL,
  user_id UUID NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connector_oauth_states_token ON connector_oauth_states(state_token);
CREATE INDEX IF NOT EXISTS idx_connector_oauth_states_expires ON connector_oauth_states(expires_at);

-- Cleanup expired states (via cron or manual)
CREATE INDEX IF NOT EXISTS idx_connector_oauth_states_cleanup ON connector_oauth_states(expires_at) WHERE expires_at < NOW();

-- RLS: Service role only (re-runnable)
ALTER TABLE connector_oauth_states ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_oauth_states" ON connector_oauth_states;
CREATE POLICY "Service role only connector_oauth_states"
  ON connector_oauth_states FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== SECTION 6: RATE LIMITING ==========
CREATE TABLE IF NOT EXISTS connector_rate_limits (
  connection_id TEXT PRIMARY KEY REFERENCES org_connections(id) ON DELETE CASCADE,
  tokens REAL NOT NULL DEFAULT 0,
  last_refill TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_connector_rate_limits_refill ON connector_rate_limits(last_refill);

-- RLS: Service role only (re-runnable)
ALTER TABLE connector_rate_limits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_rate_limits" ON connector_rate_limits;
CREATE POLICY "Service role only connector_rate_limits"
  ON connector_rate_limits FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 163_connector_events_and_org_connections_extend.sql
-- ZERO-TOUCH CONNECTORS — Extend events and org_connections (re-runnable)
-- Adds event types for OAuth/test/execute/revoke and last_test_at/last_error_code.

-- ========== org_connections: last_test_at, last_error_code ==========
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'org_connections' AND column_name = 'last_test_at'
  ) THEN
    ALTER TABLE org_connections ADD COLUMN last_test_at TIMESTAMPTZ NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'org_connections' AND column_name = 'last_error_code'
  ) THEN
    ALTER TABLE org_connections ADD COLUMN last_error_code TEXT NULL;
  END IF;
END $$;

-- ========== connector_events: extend event_type, optional connection_id for oauth_start ==========
DO $$
DECLARE
  cname text;
BEGIN
  FOR cname IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.connector_events'::regclass AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%event_type%'
  LOOP
    EXECUTE format('ALTER TABLE connector_events DROP CONSTRAINT %I', cname);
  END LOOP;
END $$;

ALTER TABLE connector_events
  ADD CONSTRAINT connector_events_event_type_check
  CHECK (event_type IN (
    'connected', 'disconnected', 'reauth_required', 'action_executed', 'action_failed',
    'token_refreshed', 'error',
    'oauth_start', 'oauth_callback', 'token_refresh', 'test_ok', 'test_fail',
    'execute_ok', 'execute_fail', 'revoke'
  ));

ALTER TABLE connector_events ALTER COLUMN connection_id DROP NOT NULL;

ALTER TABLE connector_events DROP CONSTRAINT IF EXISTS connector_events_connection_id_oauth_start;
ALTER TABLE connector_events
  ADD CONSTRAINT connector_events_connection_id_oauth_start
  CHECK (connection_id IS NOT NULL OR event_type = 'oauth_start');

CREATE INDEX IF NOT EXISTS idx_connector_events_created_desc ON connector_events(created_at DESC);



-- ============================================

-- Migration: 164_connector_execution_queue.sql
-- ZERO-TOUCH CONNECTORS — Guaranteed finish: execution queue for retries (re-runnable)

CREATE TABLE IF NOT EXISTS connector_execution_queue (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  execution_event_id TEXT NULL,
  action_key TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  payload_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN (
      'queued', 'running', 'succeeded', 'failed',
      'blocked_needs_reauth', 'blocked_guardian', 'skipped_by_contract'
    )),
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 12,
  next_retry_at TIMESTAMPTZ NULL,
  last_error_code TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (connection_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_status_retry
  ON connector_execution_queue(status, next_retry_at)
  WHERE status = 'queued' AND next_retry_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_connection
  ON connector_execution_queue(connection_id);

CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_next_retry
  ON connector_execution_queue(next_retry_at)
  WHERE status = 'queued';

ALTER TABLE connector_execution_queue ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role only connector_execution_queue" ON connector_execution_queue;
CREATE POLICY "Service role only connector_execution_queue"
  ON connector_execution_queue FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 165_proof_publications_status_machine.sql
-- PROOF PUBLICATIONS STATUS MACHINE — Hardening for mass launch (re-runnable)

-- Add status machine columns to proof_publications
ALTER TABLE proof_publications
  ADD COLUMN IF NOT EXISTS delivery_id TEXT NULL,
  ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMPTZ NULL;

-- Update status enum to include: planned, queued, sent, failed, skipped
-- Note: Existing status values may be 'queued' or 'sent', so we preserve those
-- Migration handles both old and new status values gracefully

-- Add index for status machine queries (planned/queued/failed with next_retry_at)
CREATE INDEX IF NOT EXISTS idx_proof_publications_status_retry
  ON proof_publications(status, next_retry_at)
  WHERE status IN ('planned', 'queued', 'failed') AND next_retry_at IS NOT NULL;

-- Add index for delivery_id lookups
CREATE INDEX IF NOT EXISTS idx_proof_publications_delivery_id
  ON proof_publications(delivery_id)
  WHERE delivery_id IS NOT NULL;

-- Add index for skipped publications (for observability)
CREATE INDEX IF NOT EXISTS idx_proof_publications_skipped
  ON proof_publications(status, created_at DESC)
  WHERE status = 'skipped';

-- Ensure detail_json can store skip_reason and other metadata
-- (detail_json already exists as JSONB, no change needed)

-- Note: Status transitions:
-- planned -> queued (when delivery enqueued)
-- queued -> sent (on adapter success)
-- queued -> failed (on permanent failure, with backoff)
-- planned -> skipped (when destination resolution fails)



-- ============================================

-- Migration: 166_sidecar_mesh.sql
-- UNIVERSAL RUNTIME MESH — Sidecar device registration and plan requests (re-runnable)

-- Device registrations: org + user + deviceId, last_seen, ephemeral token not stored
CREATE TABLE IF NOT EXISTS sidecar_device_registrations (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  user_id UUID NOT NULL,
  device_id TEXT NOT NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_sidecar_device_registrations_org
  ON sidecar_device_registrations(organization_id);
CREATE INDEX IF NOT EXISTS idx_sidecar_device_registrations_last_seen
  ON sidecar_device_registrations(last_seen_at DESC);

-- Plan requests for browser/desktop: subject + plan payload, status
CREATE TABLE IF NOT EXISTS sidecar_plan_requests (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  device_id TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  plan_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  idempotency_key TEXT NOT NULL UNIQUE,
  execution_event_id TEXT NULL,
  proof_hash TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sidecar_plan_requests_org_device
  ON sidecar_plan_requests(organization_id, device_id);
CREATE INDEX IF NOT EXISTS idx_sidecar_plan_requests_status
  ON sidecar_plan_requests(status) WHERE status = 'pending';

-- Observed state from sidecar/runtime (for drift detection)
CREATE TABLE IF NOT EXISTS sidecar_observed_states (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  device_id TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  observed_state_json JSONB NOT NULL DEFAULT '{}'::JSONB,
  proof_hash TEXT NULL,
  execution_event_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, device_id, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_sidecar_observed_states_org_subject
  ON sidecar_observed_states(organization_id, subject_type, subject_fingerprint);

-- Divergence records when observed != operational
CREATE TABLE IF NOT EXISTS divergence_records (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  organization_id UUID NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  operational_state_snapshot JSONB NOT NULL,
  observed_state_snapshot JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'repair_queued', 'resolved', 'conflict')),
  repair_plane TEXT NULL CHECK (repair_plane IN ('cloud', 'browser', 'desktop')),
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_divergence_records_org_status
  ON divergence_records(organization_id, status);

ALTER TABLE sidecar_device_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE sidecar_plan_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE sidecar_observed_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE divergence_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role sidecar_device_registrations" ON sidecar_device_registrations;
CREATE POLICY "Service role sidecar_device_registrations"
  ON sidecar_device_registrations FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role sidecar_plan_requests" ON sidecar_plan_requests;
CREATE POLICY "Service role sidecar_plan_requests"
  ON sidecar_plan_requests FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role sidecar_observed_states" ON sidecar_observed_states;
CREATE POLICY "Service role sidecar_observed_states"
  ON sidecar_observed_states FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role divergence_records" ON divergence_records;
CREATE POLICY "Service role divergence_records"
  ON divergence_records FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 167_sidecar_device_token_rotation.sql
-- SIDECAR — Device token rotation and revoke
ALTER TABLE sidecar_device_registrations
  ADD COLUMN IF NOT EXISTS last_token_issued_at TIMESTAMPTZ NULL;

ALTER TABLE sidecar_device_registrations
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ NULL;

COMMENT ON COLUMN sidecar_device_registrations.last_token_issued_at IS 'When the current device token was issued; tokens with iat < this (minus skew) are rejected.';
COMMENT ON COLUMN sidecar_device_registrations.revoked_at IS 'When the device was revoked; non-null => verifyDeviceToken must reject.';



-- ============================================

-- Migration: 168_execution_reliability_envelope.sql
-- Execution reliability: result envelope, detail_json, result_json, plan statuses, last_block_reason, resume_hint

-- connector_execution_queue: store final result envelope detail (PII-safe)
ALTER TABLE connector_execution_queue
  ADD COLUMN IF NOT EXISTS detail_json JSONB DEFAULT '{}'::JSONB;

-- sidecar_observed_states: store execution result envelope
ALTER TABLE sidecar_observed_states
  ADD COLUMN IF NOT EXISTS result_json JSONB DEFAULT '{}'::JSONB;

-- sidecar_plan_requests: allow manual_login_required and skipped_by_contract statuses
ALTER TABLE sidecar_plan_requests DROP CONSTRAINT IF EXISTS sidecar_plan_requests_status_check;
ALTER TABLE sidecar_plan_requests
  ADD CONSTRAINT sidecar_plan_requests_status_check
  CHECK (status IN (
    'pending', 'running', 'completed', 'failed', 'cancelled',
    'manual_login_required', 'skipped_by_contract'
  ));

-- sidecar_plan_requests: resume hint for manual login flow
ALTER TABLE sidecar_plan_requests
  ADD COLUMN IF NOT EXISTS resume_hint_json JSONB DEFAULT NULL;

-- org_connections: last block reason for UI (e.g. needs_reauth instruction)
ALTER TABLE org_connections
  ADD COLUMN IF NOT EXISTS last_block_reason TEXT DEFAULT NULL;



-- ============================================

-- Migration: 169_mass_launch_onboarding_guarantees.sql
-- Mass Launch v1.0: onboarding pairing tokens, receipt lookup, throttled metric

-- ========== ONBOARDING PAIRING TOKENS ==========
-- Short-lived HMAC-signed tokens for sidecar/runtime pairing (replay protection via stored hash)
CREATE TABLE IF NOT EXISTS onboarding_pairing_tokens (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  organization_id UUID NOT NULL,
  user_id UUID NOT NULL,
  allowed_usage TEXT[] NOT NULL DEFAULT ARRAY['sidecar_device_register', 'runtime_set_token'],
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_onboarding_pairing_tokens_org ON onboarding_pairing_tokens(organization_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_pairing_tokens_expires ON onboarding_pairing_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_onboarding_pairing_tokens_token_hash ON onboarding_pairing_tokens(token_hash);

ALTER TABLE onboarding_pairing_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role onboarding_pairing_tokens" ON onboarding_pairing_tokens;
CREATE POLICY "Service role onboarding_pairing_tokens"
  ON onboarding_pairing_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Optional device label (max 32 chars) for sidecar_device_registrations
ALTER TABLE sidecar_device_registrations
  ADD COLUMN IF NOT EXISTS device_label TEXT NULL;
ALTER TABLE sidecar_device_registrations
  ADD CONSTRAINT sidecar_device_registrations_label_length CHECK (device_label IS NULL OR char_length(device_label) <= 32);

-- ========== RECEIPT LOOKUP BY HASH (for public receipt page) ==========
-- Store artifact_hash -> minimal receipt payload for GET /api/public/receipt/:hash
CREATE TABLE IF NOT EXISTS receipt_artifact_lookup (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  artifact_hash TEXT NOT NULL UNIQUE,
  execution_event_id TEXT NULL,
  organization_id UUID NULL,
  state_finality TEXT NULL,
  state_canonical BOOLEAN NULL,
  state_reliance TEXT NULL,
  verify_event_url TEXT NULL,
  signature_valid BOOLEAN NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_receipt_artifact_lookup_hash ON receipt_artifact_lookup(artifact_hash);
CREATE INDEX IF NOT EXISTS idx_receipt_artifact_lookup_exec ON receipt_artifact_lookup(execution_event_id);

ALTER TABLE receipt_artifact_lookup ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role receipt_artifact_lookup" ON receipt_artifact_lookup;
CREATE POLICY "Service role receipt_artifact_lookup"
  ON receipt_artifact_lookup FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 170_network_edges_shared_cache_temporal.sql
-- Counterparty network graph, shared state cache, temporal accuracy (Phases 15, 18, 20)

-- ========== PHASE 15: NETWORK EDGES ==========
CREATE TABLE IF NOT EXISTS network_edges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_a_id UUID NOT NULL,
  org_b_fingerprint TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  irreversible_count INT NOT NULL DEFAULT 0,
  reliance_count INT NOT NULL DEFAULT 0,
  must_rely_count INT NOT NULL DEFAULT 0,
  conflict_count INT NOT NULL DEFAULT 0,
  last_event_execution_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_a_id, org_b_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_network_edges_org_a ON network_edges(org_a_id);
CREATE INDEX IF NOT EXISTS idx_network_edges_org_b_fp ON network_edges(org_b_fingerprint);
CREATE INDEX IF NOT EXISTS idx_network_edges_last_seen ON network_edges(last_seen_at DESC);

ALTER TABLE network_edges ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_edges" ON network_edges;
CREATE POLICY "Service role network_edges" ON network_edges FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== PHASE 18: SHARED STATE CACHE ==========
CREATE TABLE IF NOT EXISTS shared_state_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_fingerprint TEXT NOT NULL,
  canonical_state_hash TEXT NOT NULL,
  last_confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  org_scope UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(subject_fingerprint, canonical_state_hash)
);

CREATE INDEX IF NOT EXISTS idx_shared_state_cache_subject ON shared_state_cache(subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_shared_state_cache_hash ON shared_state_cache(canonical_state_hash);

ALTER TABLE shared_state_cache ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role shared_state_cache" ON shared_state_cache;
CREATE POLICY "Service role shared_state_cache" ON shared_state_cache FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== PHASE 20: NETWORK TEMPORAL ACCURACY ==========
CREATE TABLE IF NOT EXISTS network_temporal_accuracy (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  counterparty TEXT NOT NULL,
  expected_events INT NOT NULL DEFAULT 0,
  realized_events INT NOT NULL DEFAULT 0,
  accuracy NUMERIC(5,4) NOT NULL DEFAULT 0,
  window_start DATE NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, counterparty, window_start)
);

CREATE INDEX IF NOT EXISTS idx_network_temporal_accuracy_org ON network_temporal_accuracy(org_id);
CREATE INDEX IF NOT EXISTS idx_network_temporal_accuracy_counterparty ON network_temporal_accuracy(counterparty);

ALTER TABLE network_temporal_accuracy ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_temporal_accuracy" ON network_temporal_accuracy;
CREATE POLICY "Service role network_temporal_accuracy" ON network_temporal_accuracy FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 170_seamless_pairing_sessions.sql
-- SEAMLESS PAIRING SESSIONS — Browser session handshake for zero-friction device pairing
-- Removes manual token entry requirement
-- v1.1: Production hardening with state machine, rate limiting, idempotency

-- Pairing sessions: short-lived (60s), single-use, device-scoped
CREATE TABLE IF NOT EXISTS pairing_sessions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  session_id TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'claimed', 'expired', 'revoked')),
  claimed_at TIMESTAMPTZ NULL,
  revoked_at TIMESTAMPTZ NULL,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  claimed_device_id TEXT NULL,
  claimed_registration_id TEXT NULL,
  client_hint TEXT NULL,
  ip_hash TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pairing_sessions_session_id ON pairing_sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_pairing_sessions_user_id ON pairing_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_pairing_sessions_status_expires ON pairing_sessions(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_pairing_sessions_user_created ON pairing_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pairing_sessions_expires_at ON pairing_sessions(expires_at) WHERE status = 'created';

-- Auto-expire sessions
CREATE OR REPLACE FUNCTION expire_old_pairing_sessions()
RETURNS void AS $$
BEGIN
  UPDATE pairing_sessions
  SET status = 'expired'
  WHERE status = 'created' AND expires_at < NOW();
END;
$$ LANGUAGE plpgsql;

-- Add organization_id to pairing_sessions for easier lookups (denormalized)
ALTER TABLE pairing_sessions
  ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL;

-- Cleanup expired sessions (run periodically)
CREATE OR REPLACE FUNCTION cleanup_expired_pairing_sessions()
RETURNS void AS $$
BEGIN
  DELETE FROM pairing_sessions
  WHERE expires_at < NOW() - INTERVAL '1 hour';
END;
$$ LANGUAGE plpgsql;

ALTER TABLE pairing_sessions ENABLE ROW LEVEL SECURITY;

-- Service role can manage all sessions
DROP POLICY IF EXISTS "Service role pairing_sessions" ON pairing_sessions;
CREATE POLICY "Service role pairing_sessions"
  ON pairing_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Users can only read their own sessions
DROP POLICY IF EXISTS "Users can read own sessions" ON pairing_sessions;
CREATE POLICY "Users can read own sessions"
  ON pairing_sessions FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());



-- ============================================

-- Migration: 171_behavior_modes_handshakes.sql
-- Behavior modes and handshake state (Phases 21, 24)

-- ========== PHASE 21: NETWORK BEHAVIOR MODES ==========
CREATE TABLE IF NOT EXISTS network_behavior_modes (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'verify' CHECK (mode IN ('verify', 'assisted', 'passive', 'delegated')),
  upgraded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_network_behavior_modes_org ON network_behavior_modes(org_id);
CREATE INDEX IF NOT EXISTS idx_network_behavior_modes_mode ON network_behavior_modes(mode);

ALTER TABLE network_behavior_modes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_behavior_modes" ON network_behavior_modes;
CREATE POLICY "Service role network_behavior_modes" ON network_behavior_modes FOR ALL TO service_role USING (true) WITH CHECK (true);

-- ========== PHASE 24: COUNTERPARTY HANDSHAKE STATE ==========
CREATE TABLE IF NOT EXISTS network_handshakes (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  last_seen_mode TEXT NOT NULL DEFAULT 'verify' CHECK (last_seen_mode IN ('verify', 'assisted', 'passive', 'delegated')),
  last_confirmed_execution_event TEXT NULL,
  handshake_level TEXT NOT NULL DEFAULT 'none' CHECK (handshake_level IN ('none', 'observed', 'recurring', 'established')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_network_handshakes_org ON network_handshakes(org_id);
CREATE INDEX IF NOT EXISTS idx_network_handshakes_level ON network_handshakes(handshake_level);

ALTER TABLE network_handshakes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_handshakes" ON network_handshakes;
CREATE POLICY "Service role network_handshakes" ON network_handshakes FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 172_network_finalization_patterns.sql
-- Phase 27: Finalization predictor — deterministic timing from protocol history

CREATE TABLE IF NOT EXISTS network_finalization_patterns (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  avg_seconds_to_irreversible NUMERIC NOT NULL DEFAULT 0,
  p95_seconds_to_irreversible NUMERIC NOT NULL DEFAULT 0,
  samples INTEGER NOT NULL DEFAULT 0,
  sum_seconds NUMERIC NOT NULL DEFAULT 0,
  sum_squared_seconds NUMERIC NOT NULL DEFAULT 0,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, counterparty_fingerprint, subject_type)
);

CREATE INDEX IF NOT EXISTS idx_network_finalization_patterns_org ON network_finalization_patterns(org_id);
CREATE INDEX IF NOT EXISTS idx_network_finalization_patterns_updated ON network_finalization_patterns(last_updated);

ALTER TABLE network_finalization_patterns ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role network_finalization_patterns" ON network_finalization_patterns;
CREATE POLICY "Service role network_finalization_patterns" ON network_finalization_patterns FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 173_operational_intents.sql
-- Phase 33: OperationalIntent — declared desired outcome (not a workflow)

CREATE TABLE IF NOT EXISTS operational_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  desired_state TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'fulfilled', 'blocked', 'expired')),
  fulfillment_execution_event_id TEXT NULL,
  blocking_execution_event_id TEXT NULL,
  created_via TEXT NOT NULL
    CHECK (created_via IN ('api', 'sidecar', 'connector', 'runtime')),
  counterparty_fingerprint TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operational_intents_org ON operational_intents(organization_id);
CREATE INDEX IF NOT EXISTS idx_operational_intents_status ON operational_intents(status) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_operational_intents_subject ON operational_intents(organization_id, subject_type, subject_fingerprint);
CREATE INDEX IF NOT EXISTS idx_operational_intents_fulfillment ON operational_intents(fulfillment_execution_event_id) WHERE fulfillment_execution_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_operational_intents_counterparty ON operational_intents(organization_id, counterparty_fingerprint) WHERE counterparty_fingerprint IS NOT NULL;

ALTER TABLE operational_intents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role operational_intents" ON operational_intents;
CREATE POLICY "Service role operational_intents" ON operational_intents FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 174_connector_action_source_intent.sql
-- Phase 38: Connector action source (user-triggered vs intent_resolution)

ALTER TABLE connector_action_records
  ADD COLUMN IF NOT EXISTS source TEXT NULL
  CHECK (source IS NULL OR source IN ('user_triggered', 'intent_resolution'));

CREATE INDEX IF NOT EXISTS idx_connector_action_records_source
  ON connector_action_records(source) WHERE source = 'intent_resolution';



-- ============================================

-- Migration: 175_execution_scopes.sql
-- Phase 42: Execution scopes — permission + consent (no execution without enabled scope)

CREATE TABLE IF NOT EXISTS execution_scopes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  scope_key TEXT NOT NULL,
  description TEXT,
  allowed_planes TEXT[] NOT NULL DEFAULT '{}',
  allowed_action_keys TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, scope_key)
);

CREATE INDEX IF NOT EXISTS idx_execution_scopes_org ON execution_scopes(org_id);

CREATE TABLE IF NOT EXISTS connection_scope_bindings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id TEXT NOT NULL REFERENCES org_connections(id) ON DELETE CASCADE,
  scope_id UUID NOT NULL REFERENCES execution_scopes(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(connection_id, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_connection_scope_bindings_connection ON connection_scope_bindings(connection_id);
CREATE INDEX IF NOT EXISTS idx_connection_scope_bindings_scope ON connection_scope_bindings(scope_id);

CREATE TABLE IF NOT EXISTS device_scope_bindings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  organization_id UUID NOT NULL,
  scope_id UUID NOT NULL REFERENCES execution_scopes(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT false,
  is_runtime BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, device_id, scope_id)
);

CREATE INDEX IF NOT EXISTS idx_device_scope_bindings_device ON device_scope_bindings(organization_id, device_id);
CREATE INDEX IF NOT EXISTS idx_device_scope_bindings_scope ON device_scope_bindings(scope_id);

ALTER TABLE execution_scopes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_scopes" ON execution_scopes;
CREATE POLICY "Service role execution_scopes" ON execution_scopes FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE connection_scope_bindings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role connection_scope_bindings" ON connection_scope_bindings;
CREATE POLICY "Service role connection_scope_bindings" ON connection_scope_bindings FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE device_scope_bindings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role device_scope_bindings" ON device_scope_bindings;
CREATE POLICY "Service role device_scope_bindings" ON device_scope_bindings FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 176_execution_proof_trail.sql
-- Phase 43: Execution proof trail — audit-grade what ran, why, what it touched (no PII)

CREATE TABLE IF NOT EXISTS execution_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  execution_event_id TEXT NULL,
  plane TEXT NOT NULL CHECK (plane IN ('connectors', 'sidecar', 'runtime_node')),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'succeeded', 'failed', 'skipped')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ NULL,
  last_error_code TEXT NULL,
  idempotency_key TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_execution_runs_org ON execution_runs(org_id);
CREATE INDEX IF NOT EXISTS idx_execution_runs_started ON execution_runs(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_execution_runs_event ON execution_runs(execution_event_id) WHERE execution_event_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS execution_run_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES execution_runs(id) ON DELETE CASCADE,
  step_index INT NOT NULL,
  action_key TEXT NOT NULL,
  provider TEXT NULL,
  result_status TEXT NOT NULL DEFAULT 'pending' CHECK (result_status IN ('pending', 'succeeded', 'failed', 'skipped')),
  safe_detail_json JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_execution_run_steps_run ON execution_run_steps(run_id);

ALTER TABLE execution_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_runs" ON execution_runs;
CREATE POLICY "Service role execution_runs" ON execution_runs FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE execution_run_steps ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_run_steps" ON execution_run_steps;
CREATE POLICY "Service role execution_run_steps" ON execution_run_steps FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 177_autopilot_policies.sql
-- Phase 44: Autopilot mode — safe, deterministic auto-execution within scopes

CREATE TABLE IF NOT EXISTS autopilot_policies (
  org_id UUID PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT false,
  planes_allowed TEXT[] NOT NULL DEFAULT '{}',
  max_actions_per_hour INT NOT NULL DEFAULT 30,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS autopilot_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  window_start TIMESTAMPTZ NOT NULL,
  actions_count INT NOT NULL DEFAULT 0,
  UNIQUE(org_id, window_start)
);

CREATE INDEX IF NOT EXISTS idx_autopilot_activity_org_window ON autopilot_activity(org_id, window_start DESC);

ALTER TABLE autopilot_policies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role autopilot_policies" ON autopilot_policies;
CREATE POLICY "Service role autopilot_policies" ON autopilot_policies FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE autopilot_activity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role autopilot_activity" ON autopilot_activity;
CREATE POLICY "Service role autopilot_activity" ON autopilot_activity FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 178_execution_feed.sql
-- Execution Feed — human-readable activity stream + undo window

CREATE TABLE IF NOT EXISTS execution_feed_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  source_type TEXT NOT NULL CHECK (source_type IN (
    'connector', 'sidecar', 'runtime', 'intent', 'settlement', 'autopilot'
  )),
  execution_event_id TEXT NULL,
  run_id TEXT NULL,
  intent_id UUID NULL,

  subject_type TEXT NULL,
  subject_fingerprint TEXT NULL,
  human_summary TEXT NULL CHECK (human_summary IS NULL OR char_length(human_summary) <= 280),
  machine_state JSONB NULL,

  undo_until TIMESTAMPTZ NULL,
  undo_token_hash TEXT NULL,
  status TEXT NOT NULL DEFAULT 'info' CHECK (status IN (
    'info', 'pending', 'executed', 'skipped', 'blocked', 'failed'
  )),

  reference_type TEXT NULL CHECK (reference_type IN ('connector_queue', 'sidecar_plan') OR reference_type IS NULL),
  reference_id TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_execution_feed_events_org_created
  ON execution_feed_events(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_run_id
  ON execution_feed_events(run_id) WHERE run_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_intent_id
  ON execution_feed_events(intent_id) WHERE intent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_undo
  ON execution_feed_events(organization_id, status, undo_until)
  WHERE status = 'pending' AND undo_until IS NOT NULL;

ALTER TABLE execution_feed_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_feed_events" ON execution_feed_events;
CREATE POLICY "Service role execution_feed_events" ON execution_feed_events
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Allow org members to read their org's feed (for UI)
DROP POLICY IF EXISTS "Org members read execution_feed_events" ON execution_feed_events;
CREATE POLICY "Org members read execution_feed_events" ON execution_feed_events
  FOR SELECT TO authenticated
  USING (
    organization_id IN (
      SELECT organization_id FROM organization_members
      WHERE user_id = auth.uid()
    )
  );



-- ============================================

-- Migration: 179_attention_engine.sql
-- Ambient Attention Engine — weak signals stored for reasoning; no execution.

CREATE TABLE IF NOT EXISTS attention_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('connector', 'sidecar', 'runtime', 'temporal')),
  subject_type TEXT NULL,
  subject_fingerprint TEXT NULL,
  observation_type TEXT NOT NULL,
  observation_strength NUMERIC(5,4) NOT NULL CHECK (observation_strength >= 0 AND observation_strength <= 1),
  details JSONB NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_attention_observations_org_processed
  ON attention_observations(organization_id, processed_at NULLS FIRST, created_at DESC);

ALTER TABLE attention_observations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role attention_observations" ON attention_observations;
CREATE POLICY "Service role attention_observations" ON attention_observations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Allow operational_intents created by attention engine
ALTER TABLE operational_intents ADD COLUMN IF NOT EXISTS is_proactive BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN operational_intents.is_proactive IS 'Set when intent was created by Ambient Attention Engine; shown as proactive guarantee.';



-- ============================================

-- Migration: 180_operator_skill_library.sql
-- Operator Skill Library — deterministic playbooks learned from successful runs.

CREATE TABLE IF NOT EXISTS operator_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  name TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  subject_type TEXT NOT NULL,
  trigger_state TEXT NOT NULL,
  desired_state TEXT NOT NULL,
  preferred_planes TEXT[] NOT NULL DEFAULT '{}',
  allowed_action_keys TEXT[] NOT NULL DEFAULT '{}',
  selector_hints JSONB NULL,
  connector_bindings JSONB NULL,
  compiled_plan_template JSONB NOT NULL DEFAULT '{}',
  confidence NUMERIC(5,4) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  samples INT NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_skills_org_subject_trigger
  ON operator_skills(organization_id, subject_type, trigger_state);
CREATE INDEX IF NOT EXISTS idx_operator_skills_org_last_used
  ON operator_skills(organization_id, last_used_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS skill_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NULL,
  skill_id UUID NOT NULL REFERENCES operator_skills(id) ON DELETE CASCADE,
  execution_event_id TEXT NULL,
  intent_id UUID NULL,
  plane TEXT NOT NULL CHECK (plane IN ('connectors', 'sidecar', 'runtime_node', 'none')),
  status TEXT NOT NULL CHECK (status IN (
    'planned', 'enqueued', 'skipped_by_contract', 'blocked_by_scope', 'failed', 'succeeded'
  )),
  reason_code TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skill_runs_skill ON skill_runs(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_runs_org ON skill_runs(organization_id) WHERE organization_id IS NOT NULL;

ALTER TABLE operator_skills ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role operator_skills" ON operator_skills;
CREATE POLICY "Service role operator_skills" ON operator_skills
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read operator_skills" ON operator_skills;
CREATE POLICY "Org members read operator_skills" ON operator_skills
  FOR SELECT TO authenticated
  USING (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

ALTER TABLE skill_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role skill_runs" ON skill_runs;
CREATE POLICY "Service role skill_runs" ON skill_runs
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read skill_runs" ON skill_runs;
CREATE POLICY "Org members read skill_runs" ON skill_runs
  FOR SELECT TO authenticated
  USING (
    organization_id IS NULL OR organization_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );



-- ============================================

-- Migration: 181_execution_scopes_persistence.sql
-- Execution scopes persistence — direct storage per connection/device (simpler UI).

-- Add quiet_hours to autopilot_policies
ALTER TABLE autopilot_policies ADD COLUMN IF NOT EXISTS quiet_hours JSONB NULL;
COMMENT ON COLUMN autopilot_policies.quiet_hours IS 'Optional quiet hours: {enabled: boolean, start: "HH:MM", end: "HH:MM"} in org timezone.';

-- Direct scopes storage per connection (simpler than bindings)
CREATE TABLE IF NOT EXISTS execution_scopes_connections (
  connection_id TEXT PRIMARY KEY REFERENCES org_connections(id) ON DELETE CASCADE,
  scopes_json JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_execution_scopes_connections_updated
  ON execution_scopes_connections(updated_at DESC);

-- Direct scopes storage per device
CREATE TABLE IF NOT EXISTS execution_scopes_devices (
  device_id TEXT NOT NULL,
  organization_id UUID NOT NULL,
  scopes_json JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_execution_scopes_devices_org
  ON execution_scopes_devices(organization_id, updated_at DESC);

ALTER TABLE execution_scopes_connections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_scopes_connections" ON execution_scopes_connections;
CREATE POLICY "Service role execution_scopes_connections" ON execution_scopes_connections
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read execution_scopes_connections" ON execution_scopes_connections;
CREATE POLICY "Org members read execution_scopes_connections" ON execution_scopes_connections
  FOR SELECT TO authenticated
  USING (
    connection_id IN (
      SELECT id FROM org_connections WHERE organization_id IN (
        SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
      )
    )
  );

ALTER TABLE execution_scopes_devices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_scopes_devices" ON execution_scopes_devices;
CREATE POLICY "Service role execution_scopes_devices" ON execution_scopes_devices
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read execution_scopes_devices" ON execution_scopes_devices;
CREATE POLICY "Org members read execution_scopes_devices" ON execution_scopes_devices
  FOR SELECT TO authenticated
  USING (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );



-- ============================================

-- Migration: 182_org_reputation_cache.sql
-- External Trust & Operational Reputation Layer — Reputation cache

CREATE TABLE IF NOT EXISTS org_reputation_cache (
  org_fingerprint TEXT PRIMARY KEY,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload_json JSONB NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes')
);

CREATE INDEX IF NOT EXISTS idx_org_reputation_cache_expires
  ON org_reputation_cache(expires_at);

ALTER TABLE org_reputation_cache ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read org_reputation_cache" ON org_reputation_cache;
CREATE POLICY "Public read org_reputation_cache" ON org_reputation_cache
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Service role org_reputation_cache" ON org_reputation_cache;
CREATE POLICY "Service role org_reputation_cache" ON org_reputation_cache
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE org_reputation_cache IS 'Cached operational reputation for public access. No PII, org fingerprint only.';



-- ============================================

-- Migration: 183_counterparty_compatibility_state.sql
-- Autonomous Interoperability Layer — Counterparty compatibility state tracking

CREATE TABLE IF NOT EXISTS counterparty_compatibility_state (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('observe', 'assist', 'rely', 'delegate')),
  last_transition_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  transition_reason TEXT NULL,
  PRIMARY KEY (org_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_state_org
  ON counterparty_compatibility_state(org_id, last_transition_at DESC);

CREATE INDEX IF NOT EXISTS idx_counterparty_compatibility_state_fingerprint
  ON counterparty_compatibility_state(counterparty_fingerprint);

ALTER TABLE counterparty_compatibility_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role counterparty_compatibility_state" ON counterparty_compatibility_state;
CREATE POLICY "Service role counterparty_compatibility_state" ON counterparty_compatibility_state
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE counterparty_compatibility_state IS 'Tracks compatibility mode transitions per counterparty. Derived from operational history only.';



-- ============================================

-- Migration: 184_counterparty_coordination_state.sql
-- Protocol Gravity Layer — Counterparty coordination state tracking

CREATE TABLE IF NOT EXISTS counterparty_coordination_state (
  org_id UUID NOT NULL,
  counterparty_fingerprint TEXT NOT NULL,
  coordination_level TEXT NOT NULL CHECK (coordination_level IN ('none', 'observing', 'mirroring', 'synchronized')),
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  transition_reason TEXT NULL,
  PRIMARY KEY (org_id, counterparty_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_counterparty_coordination_state_org
  ON counterparty_coordination_state(org_id, last_updated DESC);

CREATE INDEX IF NOT EXISTS idx_counterparty_coordination_state_fingerprint
  ON counterparty_coordination_state(counterparty_fingerprint);

ALTER TABLE counterparty_coordination_state ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role counterparty_coordination_state" ON counterparty_coordination_state;
CREATE POLICY "Service role counterparty_coordination_state" ON counterparty_coordination_state
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE counterparty_coordination_state IS 'Tracks coordination level between organizations. Derived from operational history only.';



-- ============================================

-- Migration: 185_subject_bindings.sql
-- Default Network Effect Layer — Subject binding registry

CREATE TABLE IF NOT EXISTS subject_bindings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  device_id TEXT NULL,
  connection_id TEXT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  provider_hint TEXT NULL CHECK (provider_hint IN ('slack', 'jira', 'zendesk', 'salesforce', 'okta', 'google', 'stripe', 'microsoft', 'web')),
  tab_context_hash TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (device_id IS NOT NULL AND connection_id IS NULL) OR
    (device_id IS NULL AND connection_id IS NOT NULL) OR
    (device_id IS NULL AND connection_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_subject_bindings_org_subject
  ON subject_bindings(organization_id, subject_type, subject_fingerprint);

CREATE INDEX IF NOT EXISTS idx_subject_bindings_device
  ON subject_bindings(device_id) WHERE device_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subject_bindings_connection
  ON subject_bindings(connection_id) WHERE connection_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subject_bindings_provider
  ON subject_bindings(provider_hint) WHERE provider_hint IS NOT NULL;

ALTER TABLE subject_bindings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role subject_bindings" ON subject_bindings;
CREATE POLICY "Service role subject_bindings" ON subject_bindings
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read subject_bindings" ON subject_bindings;
CREATE POLICY "Org members read subject_bindings" ON subject_bindings
  FOR SELECT TO authenticated
  USING (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

COMMENT ON TABLE subject_bindings IS 'Registry of subject bindings for autopilot routing. No PII, fingerprint-only.';



-- ============================================

-- Migration: 186_device_type.sql
-- Add device_type to sidecar_device_registrations for mobile/web distinction

ALTER TABLE sidecar_device_registrations
ADD COLUMN IF NOT EXISTS device_type TEXT NOT NULL DEFAULT 'chrome_extension'
CHECK (device_type IN ('chrome_extension', 'edge_extension', 'firefox_extension', 'mobile_web', 'desktop_runtime'));

CREATE INDEX IF NOT EXISTS idx_sidecar_device_registrations_device_type
ON sidecar_device_registrations(organization_id, device_type);

COMMENT ON COLUMN sidecar_device_registrations.device_type IS 'Device type: chrome_extension, edge_extension, firefox_extension, mobile_web, desktop_runtime';



-- ============================================

-- Migration: 186_reference_distribution.sql
-- Protocol Distribution Layer — Reference distribution settings and observations

-- Add reference mode to org_connections
ALTER TABLE org_connections ADD COLUMN IF NOT EXISTS execution_reference_mode TEXT NULL CHECK (execution_reference_mode IN ('off', 'compact', 'full'));
COMMENT ON COLUMN org_connections.execution_reference_mode IS 'Reference distribution mode: off (disabled), compact (minimal), full (human-readable block). Default: compact.';

-- Reference observations (passive cross-org propagation)
CREATE TABLE IF NOT EXISTS reference_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  observer_org_id UUID NOT NULL,
  source_org_id UUID NOT NULL,
  execution_event_id TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  channel_type TEXT NOT NULL CHECK (channel_type IN ('web', 'email', 'ticket', 'document')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reference_observations_observer
  ON reference_observations(observer_org_id, last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_reference_observations_source
  ON reference_observations(source_org_id, execution_event_id);

CREATE INDEX IF NOT EXISTS idx_reference_observations_event
  ON reference_observations(execution_event_id);

ALTER TABLE reference_observations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role reference_observations" ON reference_observations;
CREATE POLICY "Service role reference_observations" ON reference_observations
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read reference_observations" ON reference_observations;
CREATE POLICY "Org members read reference_observations" ON reference_observations
  FOR SELECT TO authenticated
  USING (
    observer_org_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

COMMENT ON TABLE reference_observations IS 'Passive tracking of reference observations for reputation & network strength. No PII, no tracking.';

-- Org-level reference distribution settings
CREATE TABLE IF NOT EXISTS org_reference_settings (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  attach_references BOOLEAN NOT NULL DEFAULT true,
  allow_compact BOOLEAN NOT NULL DEFAULT true,
  allow_full BOOLEAN NOT NULL DEFAULT false,
  allow_pre_final BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE org_reference_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_reference_settings" ON org_reference_settings;
CREATE POLICY "Service role org_reference_settings" ON org_reference_settings
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members manage org_reference_settings" ON org_reference_settings;
CREATE POLICY "Org members manage org_reference_settings" ON org_reference_settings
  FOR ALL TO authenticated
  USING (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  )
  WITH CHECK (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

COMMENT ON TABLE org_reference_settings IS 'Organization-level reference distribution controls.';



-- ============================================

-- Migration: 187_autonomous_coordination.sql
-- Autonomous Coordination Layer — Pre-execution intent broadcast and coordination

-- Public intent broadcast (no PII, hash-only)
CREATE TABLE IF NOT EXISTS public_intents (
  intent_hash TEXT PRIMARY KEY,
  organization_fingerprint TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  desired_state TEXT NOT NULL,
  initiating_behavior_mode TEXT NOT NULL CHECK (initiating_behavior_mode IN ('verify', 'assisted', 'passive', 'delegated')),
  expires_at TIMESTAMPTZ NOT NULL,
  confidence_level NUMERIC(5,4) NOT NULL CHECK (confidence_level >= 0 AND confidence_level <= 1),
  coordination_preference TEXT NOT NULL CHECK (coordination_preference IN ('observe', 'align', 'reserve')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  superseded_by TEXT NULL REFERENCES public_intents(intent_hash)
);

CREATE INDEX IF NOT EXISTS idx_public_intents_subject
  ON public_intents(subject_type, subject_fingerprint, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_intents_expires
  ON public_intents(expires_at) WHERE expires_at > NOW();

CREATE INDEX IF NOT EXISTS idx_public_intents_org
  ON public_intents(organization_fingerprint, created_at DESC);

ALTER TABLE public_intents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read public_intents" ON public_intents;
CREATE POLICY "Public read public_intents" ON public_intents
  FOR SELECT TO anon, authenticated
  USING (expires_at > NOW());
DROP POLICY IF EXISTS "Service role public_intents" ON public_intents;
CREATE POLICY "Service role public_intents" ON public_intents
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE public_intents IS 'Public pre-execution intent broadcast. No PII, hash-only. Expires automatically.';

-- Reservation windows (soft lock without locking)
CREATE TABLE IF NOT EXISTS intent_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  intent_hash TEXT NOT NULL REFERENCES public_intents(intent_hash) ON DELETE CASCADE,
  organization_fingerprint TEXT NOT NULL,
  valid_until TIMESTAMPTZ NOT NULL,
  confidence NUMERIC(5,4) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  superseded_by TEXT NULL REFERENCES public_intents(intent_hash),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_intent_reservations_subject
  ON intent_reservations(intent_hash, valid_until DESC);

CREATE INDEX IF NOT EXISTS idx_intent_reservations_expires
  ON intent_reservations(valid_until) WHERE valid_until > NOW();

ALTER TABLE intent_reservations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read intent_reservations" ON intent_reservations;
CREATE POLICY "Public read intent_reservations" ON intent_reservations
  FOR SELECT TO anon, authenticated
  USING (valid_until > NOW());
DROP POLICY IF EXISTS "Service role intent_reservations" ON intent_reservations;
CREATE POLICY "Service role intent_reservations" ON intent_reservations
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE intent_reservations IS 'Reservation windows for coordination. No blocking, advisory only.';

-- Coordination outcomes (network learning)
CREATE TABLE IF NOT EXISTS coordination_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  intent_hash_a TEXT NOT NULL,
  intent_hash_b TEXT NOT NULL,
  organization_fingerprint_a TEXT NOT NULL,
  organization_fingerprint_b TEXT NOT NULL,
  outcome_type TEXT NOT NULL CHECK (outcome_type IN ('both_proceeded', 'one_waited', 'conflict_occurred', 'synchronized')),
  conflict_detected BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coordination_outcomes_intents
  ON coordination_outcomes(intent_hash_a, intent_hash_b);

CREATE INDEX IF NOT EXISTS idx_coordination_outcomes_orgs
  ON coordination_outcomes(organization_fingerprint_a, organization_fingerprint_b, created_at DESC);

ALTER TABLE coordination_outcomes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role coordination_outcomes" ON coordination_outcomes;
CREATE POLICY "Service role coordination_outcomes" ON coordination_outcomes
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE coordination_outcomes IS 'Network learning: coordination outcomes for conflict prediction improvement.';



-- ============================================

-- Migration: 187_org_execution_overrides.sql
-- Org execution overrides (kill switches for incidents)

CREATE TABLE IF NOT EXISTS org_execution_overrides (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  execution_disabled BOOLEAN NOT NULL DEFAULT false,
  reason_code TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by_user_id UUID REFERENCES auth.users(id)
);

CREATE INDEX IF NOT EXISTS idx_org_execution_overrides_disabled
ON org_execution_overrides(execution_disabled, updated_at DESC);

COMMENT ON TABLE org_execution_overrides IS 'Per-org execution kill switches for incidents';
COMMENT ON COLUMN org_execution_overrides.execution_disabled IS 'When true, blocks all execution for this org';
COMMENT ON COLUMN org_execution_overrides.reason_code IS 'Short reason code (e.g., INCIDENT, MAINTENANCE)';

ALTER TABLE org_execution_overrides ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_execution_overrides" ON org_execution_overrides;
CREATE POLICY "Service role org_execution_overrides" ON org_execution_overrides
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 188_public_invites.sql
-- Public invites table (solo to team upgrade path)

CREATE TABLE IF NOT EXISTS public_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_by_user_id UUID NOT NULL REFERENCES auth.users(id),
  token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  claimed_at TIMESTAMPTZ,
  claimed_by_user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_public_invites_org
ON public_invites(organization_id, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_invites_created_by
ON public_invites(created_by_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_public_invites_token
ON public_invites(token) WHERE claimed_at IS NULL;

COMMENT ON TABLE public_invites IS 'One-time invite links for solo to team upgrade';
COMMENT ON COLUMN public_invites.token IS 'HMAC token for invite URL';
COMMENT ON COLUMN public_invites.expires_at IS 'Invite expires 10 minutes after creation';

ALTER TABLE public_invites ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role public_invites" ON public_invites;
CREATE POLICY "Service role public_invites" ON public_invites
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 189_org_execution_budgets.sql
-- Org execution budgets (cost controls)

CREATE TABLE IF NOT EXISTS org_execution_budgets (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  max_actions_per_hour INTEGER NOT NULL DEFAULT 30,
  max_actions_per_day INTEGER NOT NULL DEFAULT 500,
  max_failures_per_hour INTEGER NOT NULL DEFAULT 100,
  max_sidecar_runs_per_hour INTEGER NOT NULL DEFAULT 50,
  max_runtime_runs_per_hour INTEGER NOT NULL DEFAULT 20,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_org_execution_budgets_org
ON org_execution_budgets(organization_id);

COMMENT ON TABLE org_execution_budgets IS 'Per-org execution budgets and quotas';
COMMENT ON COLUMN org_execution_budgets.max_actions_per_hour IS 'Max connector actions per hour';
COMMENT ON COLUMN org_execution_budgets.max_actions_per_day IS 'Max connector actions per day';
COMMENT ON COLUMN org_execution_budgets.max_failures_per_hour IS 'Max failures per hour before throttling';
COMMENT ON COLUMN org_execution_budgets.max_sidecar_runs_per_hour IS 'Max sidecar execution runs per hour';
COMMENT ON COLUMN org_execution_budgets.max_runtime_runs_per_hour IS 'Max runtime node runs per hour';

ALTER TABLE org_execution_budgets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_execution_budgets" ON org_execution_budgets;
CREATE POLICY "Service role org_execution_budgets" ON org_execution_budgets
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 190_org_domain_allowlist.sql
-- Org domain allowlist (OIDC SSO)

CREATE TABLE IF NOT EXISTS org_domain_allowlist (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_org_domain_allowlist_domain
ON org_domain_allowlist(domain);

COMMENT ON TABLE org_domain_allowlist IS 'Domain allowlist for OIDC SSO auto-join';
COMMENT ON COLUMN org_domain_allowlist.domain IS 'Email domain (e.g., example.com)';

ALTER TABLE org_domain_allowlist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_domain_allowlist" ON org_domain_allowlist;
CREATE POLICY "Service role org_domain_allowlist" ON org_domain_allowlist
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 191_org_user_roles.sql
-- Org user roles (admin/operator/viewer)

ALTER TABLE organization_members
ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'operator'
CHECK (role IN ('admin', 'operator', 'viewer'));

CREATE INDEX IF NOT EXISTS idx_organization_members_role
ON organization_members(organization_id, role);

COMMENT ON COLUMN organization_members.role IS 'User role: admin (full control), operator (execute safe steps), viewer (read-only)';



-- ============================================

-- Migration: 192_org_user_sync.sql
-- Org user sync (SCIM-lite: hashed identities)

CREATE TABLE IF NOT EXISTS org_user_sync (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator' CHECK (role IN ('admin', 'operator', 'viewer')),
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, email_hash)
);

CREATE INDEX IF NOT EXISTS idx_org_user_sync_org
ON org_user_sync(organization_id, synced_at DESC);

COMMENT ON TABLE org_user_sync IS 'SCIM-lite user sync: hashed email identities';
COMMENT ON COLUMN org_user_sync.email_hash IS 'SHA-256 hash of email (salted with org secret)';

ALTER TABLE org_user_sync ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_user_sync" ON org_user_sync;
CREATE POLICY "Service role org_user_sync" ON org_user_sync
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 193_query_optimization_indexes.sql
-- Query optimization indexes (performance hardening)

-- execution_feed_events: org_id + status + created_at (common query pattern)
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_org_status_created
ON execution_feed_events(organization_id, status, created_at DESC);

-- execution_runs: org_id + created_at (recent runs)
CREATE INDEX IF NOT EXISTS idx_execution_runs_org_created
ON execution_runs(organization_id, created_at DESC);

-- operational_intents: org_id + status + expires_at (pending intents)
CREATE INDEX IF NOT EXISTS idx_operational_intents_org_status_expires
ON operational_intents(organization_id, status, expires_at DESC NULLS LAST);

-- connector_execution_queue: org_id + status + created_at (pending queue)
CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_org_status_created
ON connector_execution_queue(organization_id, status, created_at DESC);

-- execution_feed_events: execution_event_id lookup (for reference endpoint)
CREATE INDEX IF NOT EXISTS idx_execution_feed_events_execution_event_id
ON execution_feed_events(execution_event_id) WHERE execution_event_id IS NOT NULL;

COMMENT ON INDEX idx_execution_feed_events_org_status_created IS 'Optimizes org feed queries by status and recency';
COMMENT ON INDEX idx_execution_runs_org_created IS 'Optimizes recent runs queries per org';
COMMENT ON INDEX idx_operational_intents_org_status_expires IS 'Optimizes pending intent queries with expiration';



-- ============================================

-- Migration: 194_mirror_worker_locks.sql
-- Mirror worker distributed locks (cluster safety)

CREATE TABLE IF NOT EXISTS mirror_worker_locks (
  lock_id TEXT PRIMARY KEY,
  ref_hash TEXT NOT NULL,
  worker_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mirror_worker_locks_ref_hash
ON mirror_worker_locks(ref_hash, expires_at);

CREATE INDEX IF NOT EXISTS idx_mirror_worker_locks_expires
ON mirror_worker_locks(expires_at);

COMMENT ON TABLE mirror_worker_locks IS 'Distributed locks for mirror-worker cluster idempotency';
COMMENT ON COLUMN mirror_worker_locks.lock_id IS 'Unique lock identifier (hash of ref_hash + worker_id)';
COMMENT ON COLUMN mirror_worker_locks.ref_hash IS 'Reference hash being locked';
COMMENT ON COLUMN mirror_worker_locks.worker_id IS 'Worker instance identifier';

ALTER TABLE mirror_worker_locks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role mirror_worker_locks" ON mirror_worker_locks;
CREATE POLICY "Service role mirror_worker_locks" ON mirror_worker_locks
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 195_plan_hash.sql
-- Add plan_hash column to execution_runs for reproducibility

ALTER TABLE execution_runs
ADD COLUMN IF NOT EXISTS plan_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_execution_runs_plan_hash
ON execution_runs(plan_hash) WHERE plan_hash IS NOT NULL;

COMMENT ON COLUMN execution_runs.plan_hash IS 'Deterministic hash of plan inputs (subject, scopes, guardian mode) for reproducibility';



-- ============================================

-- Migration: 196_execution_idempotency_keys.sql
-- Execution Reliability Contract (ERC): Cross-plane idempotency key claiming
-- Prevents duplicate execution across connectors, sidecar, runtime_node, autopilot

CREATE TABLE IF NOT EXISTS execution_idempotency_keys (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('connectors', 'sidecar', 'runtime_node', 'autopilot')),
  status TEXT NOT NULL DEFAULT 'claimed' CHECK (status IN ('claimed', 'completed', 'failed')),
  run_id TEXT NULL, -- References execution_runs(id) when available
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_execution_idempotency_keys_org_key
  ON execution_idempotency_keys(organization_id, idempotency_key);

CREATE INDEX IF NOT EXISTS idx_execution_idempotency_keys_status
  ON execution_idempotency_keys(status) WHERE status = 'claimed';

CREATE INDEX IF NOT EXISTS idx_execution_idempotency_keys_run_id
  ON execution_idempotency_keys(run_id) WHERE run_id IS NOT NULL;

-- Cleanup old completed/failed keys (older than 7 days)
CREATE INDEX IF NOT EXISTS idx_execution_idempotency_keys_cleanup
  ON execution_idempotency_keys(last_seen_at)
  WHERE status IN ('completed', 'failed');

COMMENT ON TABLE execution_idempotency_keys IS 'Cross-plane idempotency key claiming for Execution Reliability Contract (ERC). Prevents duplicate execution across all planes.';
COMMENT ON COLUMN execution_idempotency_keys.idempotency_key IS '32-character hex idempotency key from buildExecutionIdempotencyKey';
COMMENT ON COLUMN execution_idempotency_keys.source IS 'Which plane claimed this key (connectors, sidecar, runtime_node, autopilot)';
COMMENT ON COLUMN execution_idempotency_keys.status IS 'claimed: work enqueued, completed: execution succeeded, failed: execution failed';
COMMENT ON COLUMN execution_idempotency_keys.run_id IS 'References execution_runs(id) when execution starts';

ALTER TABLE execution_idempotency_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role execution_idempotency_keys" ON execution_idempotency_keys;
CREATE POLICY "Service role execution_idempotency_keys"
  ON execution_idempotency_keys FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Add request_idempotency_key column to connector_execution_queue for correlation
ALTER TABLE connector_execution_queue
  ADD COLUMN IF NOT EXISTS request_idempotency_key TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_connector_execution_queue_request_idempotency
  ON connector_execution_queue(request_idempotency_key)
  WHERE request_idempotency_key IS NOT NULL;

COMMENT ON COLUMN connector_execution_queue.request_idempotency_key IS 'Cross-plane idempotency key for correlation with execution_idempotency_keys';

-- Add request_idempotency_key column to sidecar_plan_requests for correlation
ALTER TABLE sidecar_plan_requests
  ADD COLUMN IF NOT EXISTS request_idempotency_key TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_sidecar_plan_requests_request_idempotency
  ON sidecar_plan_requests(request_idempotency_key)
  WHERE request_idempotency_key IS NOT NULL;

COMMENT ON COLUMN sidecar_plan_requests.request_idempotency_key IS 'Cross-plane idempotency key for correlation with execution_idempotency_keys';

-- Add request_idempotency_key column to execution_runs for correlation (if not exists)
ALTER TABLE execution_runs
  ADD COLUMN IF NOT EXISTS request_idempotency_key TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_execution_runs_request_idempotency
  ON execution_runs(request_idempotency_key)
  WHERE request_idempotency_key IS NOT NULL;

COMMENT ON COLUMN execution_runs.request_idempotency_key IS 'Cross-plane idempotency key for correlation with execution_idempotency_keys';



-- ============================================

-- Migration: 197_provider_circuit_breakers.sql
-- Provider Circuit Breakers — Per-provider failure protection
-- Execution Reliability Contract (ERC): Prevents cascading vendor failures

CREATE TABLE IF NOT EXISTS provider_circuit_breakers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  provider TEXT NOT NULL, -- e.g., 'slack', 'jira', 'zendesk', 'google'
  state TEXT NOT NULL DEFAULT 'closed' CHECK (state IN ('closed', 'open', 'half_open')),
  opened_at TIMESTAMPTZ NULL,
  last_error_code TEXT NULL,
  failure_count_5m INT NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_provider_circuit_breakers_org_provider
  ON provider_circuit_breakers(organization_id, provider);

CREATE INDEX IF NOT EXISTS idx_provider_circuit_breakers_state
  ON provider_circuit_breakers(state) WHERE state IN ('open', 'half_open');

CREATE INDEX IF NOT EXISTS idx_provider_circuit_breakers_next_retry
  ON provider_circuit_breakers(next_retry_at) WHERE next_retry_at IS NOT NULL;

COMMENT ON TABLE provider_circuit_breakers IS 'Per-provider circuit breakers for Execution Reliability Contract (ERC). Prevents cascading vendor failures.';
COMMENT ON COLUMN provider_circuit_breakers.state IS 'closed: normal operation, open: blocked after failures, half_open: testing recovery';
COMMENT ON COLUMN provider_circuit_breakers.failure_count_5m IS 'Failure count in last 5 minutes (resets when circuit closes)';
COMMENT ON COLUMN provider_circuit_breakers.next_retry_at IS 'When to retry (cooldown for open, window end for half_open)';

ALTER TABLE provider_circuit_breakers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role provider_circuit_breakers" ON provider_circuit_breakers;
CREATE POLICY "Service role provider_circuit_breakers"
  ON provider_circuit_breakers FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 198_feature_flags.sql
-- Feature Flags & Rollout Engine
-- v1.10.1 Controlled Rollout Mode

CREATE TABLE IF NOT EXISTS feature_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  description TEXT,
  enabled_globally BOOLEAN NOT NULL DEFAULT false,
  rollout_percentage INTEGER NOT NULL DEFAULT 0 CHECK (rollout_percentage >= 0 AND rollout_percentage <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feature_flags_key ON feature_flags(key);

CREATE TABLE IF NOT EXISTS org_feature_overrides (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL REFERENCES feature_flags(key) ON DELETE CASCADE,
  forced_enabled BOOLEAN, -- NULL = use rollout logic, true/false = override
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, feature_key)
);

CREATE INDEX IF NOT EXISTS idx_org_feature_overrides_org ON org_feature_overrides(organization_id);
CREATE INDEX IF NOT EXISTS idx_org_feature_overrides_feature ON org_feature_overrides(feature_key);

-- RLS Policies
ALTER TABLE feature_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_feature_overrides ENABLE ROW LEVEL SECURITY;

-- Service role has full access
CREATE POLICY "service_role_full_access_feature_flags" ON feature_flags
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "service_role_full_access_org_overrides" ON org_feature_overrides
  FOR ALL USING (auth.role() = 'service_role');

-- Org members can read overrides for their org
CREATE POLICY "org_members_read_overrides" ON org_feature_overrides
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );

-- Initialize risky feature flags (all OFF by default)
INSERT INTO feature_flags (key, description, enabled_globally, rollout_percentage) VALUES
  ('autopilot_mode', 'Autopilot execution mode', false, 0),
  ('skill_library_execution', 'Skill library execution', false, 0),
  ('mirror_worker_strict_mode', 'Mirror worker strict mode enforcement', false, 0),
  ('delegated_behavior_mode', 'Delegated behavior mode', false, 0),
  ('cross_org_preconfirmation', 'Cross-org preconfirmation', false, 0)
ON CONFLICT (key) DO NOTHING;



-- ============================================

-- Migration: 199_execution_error_budgets.sql
-- Execution Error Budget System (SLO Discipline)
-- v1.10.1 Controlled Rollout Mode

CREATE TABLE IF NOT EXISTS execution_error_budgets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  total_executions INTEGER NOT NULL DEFAULT 0,
  failed_executions INTEGER NOT NULL DEFAULT 0,
  error_budget_remaining FLOAT NOT NULL DEFAULT 1.0,
  slo_target FLOAT NOT NULL DEFAULT 0.995, -- 99.5% success rate
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, period_start)
);

CREATE INDEX IF NOT EXISTS idx_execution_error_budgets_org_period ON execution_error_budgets(organization_id, period_start DESC);
CREATE INDEX IF NOT EXISTS idx_execution_error_budgets_period_end ON execution_error_budgets(period_end);

-- RLS Policies
ALTER TABLE execution_error_budgets ENABLE ROW LEVEL SECURITY;

-- Service role has full access
CREATE POLICY "service_role_full_access_error_budgets" ON execution_error_budgets
  FOR ALL USING (auth.role() = 'service_role');

-- Org members can read their org's budgets
CREATE POLICY "org_members_read_error_budgets" ON execution_error_budgets
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );



-- ============================================

-- Migration: 200_canary_orgs.sql
-- Canary Rollout System
-- v1.10.1 Controlled Rollout Mode

CREATE TABLE IF NOT EXISTS canary_orgs (
  organization_id UUID NOT NULL PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  cohort TEXT NOT NULL CHECK (cohort IN ('alpha', 'beta', 'ga')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_canary_orgs_cohort ON canary_orgs(cohort);

-- RLS Policies
ALTER TABLE canary_orgs ENABLE ROW LEVEL SECURITY;

-- Service role has full access
CREATE POLICY "service_role_full_access_canary_orgs" ON canary_orgs
  FOR ALL USING (auth.role() = 'service_role');

-- Org members can read their canary status
CREATE POLICY "org_members_read_canary_status" ON canary_orgs
  FOR SELECT USING (
    organization_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );



-- ============================================

-- Migration: 201_circuit_breaker_escalation.sql
-- Circuit Breaker Escalation Policy
-- v1.10.1 Controlled Rollout Mode

-- Add locked_open state to circuit breakers
ALTER TABLE provider_circuit_breakers
  DROP CONSTRAINT IF EXISTS provider_circuit_breakers_state_check;

ALTER TABLE provider_circuit_breakers
  ADD CONSTRAINT provider_circuit_breakers_state_check
  CHECK (state IN ('closed', 'open', 'half_open', 'locked_open'));

-- Add escalation tracking
ALTER TABLE provider_circuit_breakers
  ADD COLUMN IF NOT EXISTS open_count_1h INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_open_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS lock_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_circuit_breakers_locked ON provider_circuit_breakers(state, locked_at)
  WHERE state = 'locked_open';



-- ============================================

-- Migration: 226_delegated_completion_sessions.sql
-- Multi-Step Delegated Completion Engine (MDCE)
-- One active session per subject; event-driven continuation.

CREATE TABLE IF NOT EXISTS delegated_completion_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  intent_id UUID NULL REFERENCES operational_intents(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'completed', 'blocked', 'expired')),
  attention_level_snapshot TEXT NOT NULL DEFAULT 'observe'
    CHECK (attention_level_snapshot IN ('observe', 'assist', 'rely', 'delegate')),
  last_progress_at TIMESTAMPTZ NULL,
  next_check_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completion_goal_state TEXT NOT NULL DEFAULT 'completed',
  max_lifetime_hours INTEGER NOT NULL DEFAULT 72,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_delegated_sessions_org_status ON delegated_completion_sessions(organization_id, status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_delegated_sessions_next_check ON delegated_completion_sessions(next_check_at) WHERE status = 'active';

COMMENT ON TABLE delegated_completion_sessions IS 'MDCE: one active session per subject; continuation runs when next_check_at due and gates allow.';

ALTER TABLE delegated_completion_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_delegated_sessions" ON delegated_completion_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 227_cross_org_coordination.sql
-- Cross-Organization Delegated Coordination (CODC)
-- No PII, no org identifiers; coordination via hashed subject and org IDs.

CREATE TABLE IF NOT EXISTS cross_org_subjects (
  subject_hash TEXT PRIMARY KEY,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  coordination_level TEXT NOT NULL DEFAULT 'isolated'
    CHECK (coordination_level IN ('isolated', 'observed', 'aligned', 'synchronized')),
  org_count INTEGER NOT NULL DEFAULT 1,
  recent_conflict_count INTEGER NOT NULL DEFAULT 0,
  recent_confirmation_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cross_org_subjects_coordination ON cross_org_subjects(coordination_level) WHERE coordination_level != 'isolated';
CREATE INDEX IF NOT EXISTS idx_cross_org_subjects_activity ON cross_org_subjects(last_activity_at DESC);

COMMENT ON TABLE cross_org_subjects IS 'CODC: shared subject coordination index. subject_hash = sha256(subject_type + subject_fingerprint). No PII, no org IDs.';

CREATE TABLE IF NOT EXISTS cross_org_participants (
  subject_hash TEXT NOT NULL REFERENCES cross_org_subjects(subject_hash) ON DELETE CASCADE,
  organization_id_hash TEXT NOT NULL,
  behavior_mode_snapshot TEXT NOT NULL DEFAULT 'observe'
    CHECK (behavior_mode_snapshot IN ('observe', 'assist', 'rely', 'delegate')),
  last_confirmation_at TIMESTAMPTZ NULL,
  last_conflict_at TIMESTAMPTZ NULL,
  confidence_score FLOAT NOT NULL DEFAULT 0.5,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (subject_hash, organization_id_hash)
);

CREATE INDEX IF NOT EXISTS idx_cross_org_participants_subject ON cross_org_participants(subject_hash);
CREATE INDEX IF NOT EXISTS idx_cross_org_participants_confirmation ON cross_org_participants(subject_hash, last_confirmation_at DESC) WHERE last_confirmation_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cross_org_participants_conflict ON cross_org_participants(subject_hash, last_conflict_at DESC) WHERE last_conflict_at IS NOT NULL;

COMMENT ON TABLE cross_org_participants IS 'CODC: session participation. organization_id_hash = sha256(organization_id). Never stores actual org IDs.';

ALTER TABLE cross_org_subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_cross_org_subjects" ON cross_org_subjects FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE cross_org_participants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_cross_org_participants" ON cross_org_participants FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 228_public_intents_v2.sql
-- ICIN — Public Intent v2 (Non-PII). Extend public_intents for canonical intent hashes.

-- Add columns (nullable for existing rows)
ALTER TABLE public_intents
  ADD COLUMN IF NOT EXISTS subject_hash TEXT,
  ADD COLUMN IF NOT EXISTS canonical_intent_hash TEXT,
  ADD COLUMN IF NOT EXISTS intent_type TEXT,
  ADD COLUMN IF NOT EXISTS action_key TEXT,
  ADD COLUMN IF NOT EXISTS desired_state_hash TEXT,
  ADD COLUMN IF NOT EXISTS plane_hint TEXT,
  ADD COLUMN IF NOT EXISTS ttl_seconds INT NOT NULL DEFAULT 300,
  ADD COLUMN IF NOT EXISTS org_id_hash TEXT,
  ADD COLUMN IF NOT EXISTS confidence REAL NOT NULL DEFAULT 0.5,
  ADD COLUMN IF NOT EXISTS coordination_level_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS mode_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS refusal_code TEXT;

-- Constraint: intent_type allowlist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_intents_intent_type_allowlist'
  ) THEN
    ALTER TABLE public_intents ADD CONSTRAINT public_intents_intent_type_allowlist
      CHECK (intent_type IS NULL OR intent_type IN (
        'update_state', 'repair_drift', 'publish_proof', 'close_ticket',
        'comment', 'note', 'message', 'attach_reference'
      ));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_intents_plane_hint_allowlist'
  ) THEN
    ALTER TABLE public_intents ADD CONSTRAINT public_intents_plane_hint_allowlist
      CHECK (plane_hint IS NULL OR plane_hint IN ('connectors', 'sidecar', 'runtime_node'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_intents_coordination_snapshot_allowlist'
  ) THEN
    ALTER TABLE public_intents ADD CONSTRAINT public_intents_coordination_snapshot_allowlist
      CHECK (coordination_level_snapshot IS NULL OR coordination_level_snapshot IN ('isolated', 'observed', 'aligned', 'synchronized'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'public_intents_mode_snapshot_allowlist'
  ) THEN
    ALTER TABLE public_intents ADD CONSTRAINT public_intents_mode_snapshot_allowlist
      CHECK (mode_snapshot IS NULL OR mode_snapshot IN ('observe', 'assist', 'rely', 'delegate'));
  END IF;
END $$;

-- Unique on canonical_intent_hash for new rows (nullable so existing rows valid)
CREATE UNIQUE INDEX IF NOT EXISTS idx_public_intents_canonical_intent_hash
  ON public_intents(canonical_intent_hash) WHERE canonical_intent_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_public_intents_v2_subject_expires
  ON public_intents(subject_hash, expires_at DESC) WHERE subject_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_public_intents_v2_subject_created
  ON public_intents(subject_hash, created_at DESC) WHERE subject_hash IS NOT NULL;

COMMENT ON COLUMN public_intents.subject_hash IS 'ICIN: sha256(subject_type|subject_fingerprint). No PII.';
COMMENT ON COLUMN public_intents.canonical_intent_hash IS 'ICIN: sha256(subjectHash|intentType|actionKey|desiredStateHash|windowStartMinute).';
COMMENT ON COLUMN public_intents.org_id_hash IS 'ICIN: sha256(org_id). Never store actual org IDs.';



-- ============================================

-- Migration: 229_reservations_v2.sql
-- ICIN — Intent Reservations v2. Advisory only; no blocking.

ALTER TABLE intent_reservations
  ADD COLUMN IF NOT EXISTS subject_hash TEXT,
  ADD COLUMN IF NOT EXISTS canonical_intent_hash TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS org_id_hash TEXT;

-- Backfill expires_at from valid_until for existing rows
UPDATE intent_reservations SET expires_at = valid_until WHERE expires_at IS NULL AND valid_until IS NOT NULL;

-- Unique per subject per org (soft window)
CREATE UNIQUE INDEX IF NOT EXISTS idx_intent_reservations_subject_org
  ON intent_reservations(subject_hash, org_id_hash) WHERE subject_hash IS NOT NULL AND org_id_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_intent_reservations_v2_subject_expires
  ON intent_reservations(subject_hash, expires_at DESC) WHERE subject_hash IS NOT NULL;

COMMENT ON COLUMN intent_reservations.org_id_hash IS 'ICIN: sha256(organization_id). Never store actual org IDs.';

-- ICIN negotiation outcomes (for conflict probability tuning)
CREATE TABLE IF NOT EXISTS icin_negotiation_outcomes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_hash TEXT NOT NULL,
  canonical_intent_hash TEXT NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('proceeded', 'delayed', 'conflict_detected', 'confirmed')),
  observed_conflict BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_icin_negotiation_outcomes_subject ON icin_negotiation_outcomes(subject_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_icin_negotiation_outcomes_intent ON icin_negotiation_outcomes(canonical_intent_hash);

ALTER TABLE icin_negotiation_outcomes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_icin_negotiation_outcomes" ON icin_negotiation_outcomes FOR ALL TO service_role USING (true) WITH CHECK (true);
COMMENT ON TABLE icin_negotiation_outcomes IS 'ICIN: negotiation outcomes for conflict threshold learning. No PII.';



-- ============================================

-- Migration: 230_autonomous_roles.sql
-- AOR — Autonomous Operational Roles. Role memory per subject/org/action_family (hashes only).

CREATE TABLE IF NOT EXISTS subject_role_memory (
  subject_hash TEXT NOT NULL,
  org_id_hash TEXT NOT NULL,
  action_family TEXT NOT NULL,
  executions INT NOT NULL DEFAULT 0,
  confirmations INT NOT NULL DEFAULT 0,
  conflicts INT NOT NULL DEFAULT 0,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  role TEXT NULL CHECK (role IN ('executor', 'confirmer', 'observer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (subject_hash, org_id_hash, action_family)
);

CREATE INDEX IF NOT EXISTS idx_subject_role_memory_subject_family
  ON subject_role_memory(subject_hash, action_family);

CREATE INDEX IF NOT EXISTS idx_subject_role_memory_subject_seen
  ON subject_role_memory(subject_hash, last_seen_at DESC);

COMMENT ON TABLE subject_role_memory IS 'AOR: behavioral role memory. No org identifiers — only hashes.';

ALTER TABLE subject_role_memory ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_role_memory" ON subject_role_memory
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 231_causal_proof_graph.sql
-- CPG — Causal Proof Graph. Append-only; deterministic cause inference from finalized state.

CREATE TABLE IF NOT EXISTS causal_events (
  execution_event_id TEXT PRIMARY KEY,
  subject_hash TEXT NOT NULL,
  org_id_hash TEXT NULL,
  event_type TEXT NOT NULL,
  finalized_at TIMESTAMPTZ NOT NULL,
  canonical BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE causal_events IS 'CPG: canonical finalized events; append-only.';
COMMENT ON COLUMN causal_events.org_id_hash IS 'Hashed org for same-org confidence; no org identity.';

CREATE INDEX IF NOT EXISTS idx_causal_events_subject_hash ON causal_events(subject_hash);
CREATE INDEX IF NOT EXISTS idx_causal_events_finalized_at ON causal_events(finalized_at DESC);

CREATE TABLE IF NOT EXISTS causal_links (
  id BIGSERIAL PRIMARY KEY,
  cause_event_id TEXT NOT NULL,
  effect_event_id TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  relation_type TEXT NOT NULL,
  confidence REAL NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_causal_links_cause_effect ON causal_links(cause_event_id, effect_event_id);
CREATE INDEX IF NOT EXISTS idx_causal_links_cause ON causal_links(cause_event_id);
CREATE INDEX IF NOT EXISTS idx_causal_links_effect ON causal_links(effect_event_id);
CREATE INDEX IF NOT EXISTS idx_causal_links_subject ON causal_links(subject_hash);

COMMENT ON TABLE causal_links IS 'CPG: causal links between events; append-only.';

-- When conflict detected we mark link as invalid (confidence treated as 0); never delete.
CREATE TABLE IF NOT EXISTS causal_link_invalidations (
  id BIGSERIAL PRIMARY KEY,
  link_id BIGINT NOT NULL REFERENCES causal_links(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_causal_link_invalidations_link ON causal_link_invalidations(link_id);

ALTER TABLE causal_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_causal_events" ON causal_events FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE causal_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_causal_links" ON causal_links FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE causal_link_invalidations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_causal_link_invalidations" ON causal_link_invalidations FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 232_operational_reliance.sql
-- OLT — Operational Liability Transfer. Reliance memory per subject (append-only history).

CREATE TABLE IF NOT EXISTS reliance_subjects (
  subject_hash TEXT PRIMARY KEY,
  confirmations INT NOT NULL DEFAULT 0,
  conflicts INT NOT NULL DEFAULT 0,
  last_confirmation_at TIMESTAMPTZ NULL,
  last_conflict_at TIMESTAMPTZ NULL,
  reliability_score REAL NOT NULL DEFAULT 0,
  reliance_level TEXT NOT NULL DEFAULT 'verify'
    CHECK (reliance_level IN ('verify', 'consistent', 'reliable', 'trusted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reliance_subjects_level ON reliance_subjects(reliance_level);
CREATE INDEX IF NOT EXISTS idx_reliance_subjects_last_confirmation ON reliance_subjects(last_confirmation_at DESC);

COMMENT ON TABLE reliance_subjects IS 'OLT: operational reliance memory. No org identity. Deterministic scoring.';

ALTER TABLE reliance_subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_reliance_subjects" ON reliance_subjects
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 233_subject_profiles.sql
-- ExecutionOS v2 — Subject Profiles (Vertical Mode). Deterministic profile lookup.

CREATE TABLE IF NOT EXISTS subject_profiles (
  subject_hash TEXT PRIMARY KEY,
  profile_type TEXT NOT NULL
    CHECK (profile_type IN ('payments_profile', 'subscription_profile', 'logistics_profile', 'support_profile')),
  economic_weight NUMERIC NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_profiles_type ON subject_profiles(profile_type);

COMMENT ON TABLE subject_profiles IS 'v2: Subject profile determines allowed event types, relation rules, action families, policy thresholds. Deterministic lookup.';
COMMENT ON COLUMN subject_profiles.economic_weight IS 'Relative economic importance (0-1). Never expose raw financial data.';

ALTER TABLE subject_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_profiles" ON subject_profiles
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 234_subject_drift.sql
-- ExecutionOS v2 — Subject Drift Detection. Append-only; deterministic drift state.

CREATE TABLE IF NOT EXISTS subject_drift (
  subject_hash TEXT PRIMARY KEY,
  drift_status TEXT NOT NULL DEFAULT 'aligned'
    CHECK (drift_status IN ('aligned', 'lagging', 'diverged')),
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  missing_expected_events INT NOT NULL DEFAULT 0,
  causal_break_detected BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_drift_status ON subject_drift(drift_status);
CREATE INDEX IF NOT EXISTS idx_subject_drift_last_checked ON subject_drift(last_checked_at DESC);

COMMENT ON TABLE subject_drift IS 'v2: Drift detection. lagging = missing expected transitions; diverged = conflicting causal branches.';

ALTER TABLE subject_drift ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_drift" ON subject_drift
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 235_billing_profile.sql
-- ExecutionOS v2.1 — Billing Profile. Extend subject_profiles for billing_profile.

-- Update CHECK constraint to include billing_profile
ALTER TABLE subject_profiles DROP CONSTRAINT IF EXISTS subject_profiles_profile_type_check;
ALTER TABLE subject_profiles ADD CONSTRAINT subject_profiles_profile_type_check
  CHECK (profile_type IN ('payments_profile', 'subscription_profile', 'logistics_profile', 'support_profile', 'billing_profile'));

COMMENT ON COLUMN subject_profiles.profile_type IS 'v2.1: billing_profile added for Stripe → Subscription → App Access synchronization.';



-- ============================================

-- Migration: 236_activation_metrics.sql
-- ExecutionOS v2.2 — Activation funnel instrumentation. No PII.

CREATE TABLE IF NOT EXISTS activation_metrics (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  stripe_webhook_connected BOOLEAN NOT NULL DEFAULT FALSE,
  provisioning_adapter_connected BOOLEAN NOT NULL DEFAULT FALSE,
  first_canonical_event_at TIMESTAMPTZ NULL,
  first_drift_detected_at TIMESTAMPTZ NULL,
  first_policy_proceed_at TIMESTAMPTZ NULL,
  subjects_cleared_count INT NOT NULL DEFAULT 0,
  last_active_at TIMESTAMPTZ NULL,
  organization_deleted_reconciliation_jobs BOOLEAN NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activation_metrics_last_active ON activation_metrics(last_active_at DESC);

COMMENT ON TABLE activation_metrics IS 'v2.2: Activation funnel. No PII.';
COMMENT ON COLUMN activation_metrics.organization_deleted_reconciliation_jobs IS 'Self-reported: org removed reconciliation job. Internal product validation only.';

ALTER TABLE activation_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_activation_metrics" ON activation_metrics
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 237_usage_limits.sql
-- ExecutionOS v2.2 — Usage limits and enterprise feature flags.

CREATE TABLE IF NOT EXISTS organization_usage (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  subjects_cleared INT NOT NULL DEFAULT 0,
  weighted_volume NUMERIC NOT NULL DEFAULT 0,
  drift_events INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, month)
);

CREATE INDEX IF NOT EXISTS idx_organization_usage_month ON organization_usage(month DESC);

COMMENT ON TABLE organization_usage IS 'v2.2: Monthly usage. Free tier: 500 subjects/month, 30-day history.';

CREATE TABLE IF NOT EXISTS organization_features (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  audit_export BOOLEAN NOT NULL DEFAULT FALSE,
  economic_weight BOOLEAN NOT NULL DEFAULT FALSE,
  drift_alerts BOOLEAN NOT NULL DEFAULT FALSE,
  extended_history BOOLEAN NOT NULL DEFAULT FALSE,
  sla_priority BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE organization_features IS 'v2.2: Enterprise features. Gated by paid tier.';

ALTER TABLE organization_usage ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_organization_usage" ON organization_usage
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE organization_features ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_organization_features" ON organization_features
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 238_v23_infrastructure.sql
-- ExecutionOS v2.3 — Infrastructure: dependencies, latency, webhook idempotency.

-- Multi-subject dependency (no cycles; application-enforced)
CREATE TABLE IF NOT EXISTS subject_dependencies (
  parent_subject_hash TEXT NOT NULL,
  child_subject_hash TEXT NOT NULL,
  relation_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (parent_subject_hash, child_subject_hash),
  CHECK (parent_subject_hash <> child_subject_hash)
);
CREATE INDEX IF NOT EXISTS idx_subject_dependencies_child ON subject_dependencies(child_subject_hash);
COMMENT ON TABLE subject_dependencies IS 'v2.3: Optional parent-child subject links. No cycles.';

-- Clearing latency (enterprise SLA; no raw org in public)
CREATE TABLE IF NOT EXISTS clearing_latency_metrics (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  avg_latency_ms NUMERIC NOT NULL DEFAULT 0,
  p95_latency_ms NUMERIC NOT NULL DEFAULT 0,
  sample_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, month)
);
COMMENT ON TABLE clearing_latency_metrics IS 'v2.3: SLA monitoring. Enterprise p95 < 500ms.';

-- Idempotent webhook ingestion (replay protection)
CREATE TABLE IF NOT EXISTS webhook_events (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  event_hash TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_events_provider_hash ON webhook_events(provider, event_hash);
COMMENT ON TABLE webhook_events IS 'v2.3: Replay protection. Never drop verification.';

ALTER TABLE subject_dependencies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_dependencies" ON subject_dependencies FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE clearing_latency_metrics ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_clearing_latency" ON clearing_latency_metrics FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE webhook_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_webhook_events" ON webhook_events FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 239_v24_ecosystem.sql
-- ExecutionOS v2.4 — Ecosystem: verification log, subject integrators, drift webhooks.

-- Cross-system verification log (no raw IP; SHA256 only)
CREATE TABLE IF NOT EXISTS verification_log (
  id BIGSERIAL PRIMARY KEY,
  execution_event_id TEXT NOT NULL,
  accessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source_ip_hash TEXT NOT NULL,
  user_agent_hash TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_verification_log_event ON verification_log(execution_event_id);
CREATE INDEX IF NOT EXISTS idx_verification_log_accessed ON verification_log(accessed_at);
COMMENT ON TABLE verification_log IS 'v2.4: How often counterparties verify references. Internal metric only.';

-- Counterparty auto-discovery: which systems touch which subjects (hashed)
CREATE TABLE IF NOT EXISTS subject_integrators (
  subject_hash TEXT NOT NULL,
  integrator_hash TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (subject_hash, integrator_hash)
);
CREATE INDEX IF NOT EXISTS idx_subject_integrators_subject ON subject_integrators(subject_hash);
COMMENT ON TABLE subject_integrators IS 'v2.4: Ecosystem overlap. Hashed integrator names only.';

-- Drift webhook registration (enterprise)
CREATE TABLE IF NOT EXISTS org_drift_webhooks (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  webhook_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id)
);
COMMENT ON TABLE org_drift_webhooks IS 'v2.4: Enterprise drift alerts. POST on drift_status diverged.';

-- Last reported drift per subject (to detect "became diverged" and fire webhook once)
CREATE TABLE IF NOT EXISTS subject_drift_last_reported (
  subject_hash TEXT NOT NULL PRIMARY KEY,
  last_drift_status TEXT NOT NULL,
  last_webhook_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE subject_drift_last_reported IS 'v2.4: Track when we last sent drift webhook for subject.';

ALTER TABLE verification_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_verification_log" ON verification_log FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE subject_integrators ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_integrators" ON subject_integrators FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE org_drift_webhooks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_org_drift_webhooks" ON org_drift_webhooks FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE subject_drift_last_reported ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_drift_last" ON subject_drift_last_reported FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 240_task_requests.sql
-- ExecutionOS — Task intake (Jarvis). INTERNAL_UI. privacy_mode strict = hashes only.

CREATE TABLE IF NOT EXISTS task_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'planned', 'executing', 'completed', 'blocked', 'needs_user_action')),
  input_hash TEXT,
  extracted_subject_type TEXT,
  extracted_subject_fingerprint TEXT,
  desired_outcome TEXT,
  plan_summary TEXT,
  execution_event_id TEXT,
  explanation JSONB,
  privacy_mode TEXT NOT NULL DEFAULT 'strict' CHECK (privacy_mode IN ('strict', 'standard'))
);

CREATE INDEX IF NOT EXISTS idx_task_requests_org ON task_requests(organization_id);
CREATE INDEX IF NOT EXISTS idx_task_requests_status ON task_requests(status);
CREATE INDEX IF NOT EXISTS idx_task_requests_created ON task_requests(created_at DESC);

COMMENT ON TABLE task_requests IS 'v2.4 Jarvis: Task intake. strict = store only hashes + minimal structured fields.';

ALTER TABLE task_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_task_requests" ON task_requests FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 241_v25_resume_and_handoff.sql
-- ExecutionOS v2.5 — Resume deep-link, QR handoff, user preferences.

-- Desktop handoff: short-lived code (2 min). No org id in payload.
CREATE TABLE IF NOT EXISTS desktop_handoff_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  subject_type TEXT,
  subject_fingerprint TEXT,
  intended_action TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_desktop_handoff_code ON desktop_handoff_sessions(code);
CREATE INDEX IF NOT EXISTS idx_desktop_handoff_expires ON desktop_handoff_sessions(expires_at);
COMMENT ON TABLE desktop_handoff_sessions IS 'v2.5: QR/code handoff. 2 min TTL. No org id.';

-- User preferences for Jarvis memory (deterministic patterns only)
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  preferred_plane TEXT,
  preferred_execution_mode TEXT,
  attention_override TEXT,
  last_5_subject_hashes TEXT[] DEFAULT '{}',
  successful_patterns_count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE user_preferences IS 'v2.5: Pre-fill suggestions, learned skill hints. No ML.';

ALTER TABLE desktop_handoff_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_desktop_handoff" ON desktop_handoff_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE user_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_user_preferences" ON user_preferences FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 242_aha_wiring.sql
-- ExecutionOS v2.7 — AHA wiring. Subject-level snapshots for trust progress and stability (deterministic).
-- No PII. No org identity in tables.

-- Reliance snapshot: last known level per subject for trust_progress.improved
CREATE TABLE IF NOT EXISTS subject_reliance_snapshot (
  subject_hash TEXT PRIMARY KEY,
  last_reliance_level TEXT NOT NULL DEFAULT 'verify'
    CHECK (last_reliance_level IN ('verify', 'consistent', 'reliable', 'trusted')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_reliance_snapshot_updated ON subject_reliance_snapshot(updated_at DESC);
COMMENT ON TABLE subject_reliance_snapshot IS 'v2.7: Last reliance level per subject for AHA trust progress. No org id.';

-- Stability snapshot: last stability score per subject for stability_improved
CREATE TABLE IF NOT EXISTS subject_stability_snapshot (
  subject_hash TEXT PRIMARY KEY,
  stability_score REAL NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_stability_snapshot_updated ON subject_stability_snapshot(updated_at DESC);
COMMENT ON TABLE subject_stability_snapshot IS 'v2.7: Last stability score per subject for AHA stability_improved. No org id.';

ALTER TABLE subject_reliance_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_reliance_snapshot" ON subject_reliance_snapshot
  FOR ALL TO service_role USING (true) WITH CHECK (true);

ALTER TABLE subject_stability_snapshot ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_stability_snapshot" ON subject_stability_snapshot
  FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 243_task_suggested_match.sql
-- ExecutionOS v2.7 — Task suggested_match. Deterministic hash match (same org, last 30d). No raw text.

ALTER TABLE task_requests
  ADD COLUMN IF NOT EXISTS suggested_match BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN task_requests.suggested_match IS 'v2.7: true when input matches a previous task (hash) in same org within 30d. UI shows "Similar to previous process."';



-- ============================================

-- Migration: 244_intents.sql
-- ExecutionOS v3 — Intent Registry. Persistent intents. No PII. subject_hash deterministic.

CREATE TABLE IF NOT EXISTS intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  intent_type TEXT NOT NULL
    CHECK (intent_type IN ('maintain', 'complete', 'monitor', 'guard', 'optimize')),
  desired_state_json JSONB NOT NULL DEFAULT '{}',
  allowed_planes TEXT[] NOT NULL DEFAULT '{}',
  risk_threshold NUMERIC(5,4) NOT NULL DEFAULT 0.5 CHECK (risk_threshold >= 0 AND risk_threshold <= 1),
  approval_mode TEXT NOT NULL DEFAULT 'auto'
    CHECK (approval_mode IN ('auto', 'confirm_once', 'always_confirm')),
  escalation_mode TEXT NOT NULL DEFAULT 'notify'
    CHECK (escalation_mode IN ('none', 'notify', 'block')),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_intents_org_subject ON intents(organization_id, subject_hash);
CREATE INDEX IF NOT EXISTS idx_intents_active ON intents(active) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_intents_org_active ON intents(organization_id, active) WHERE active = true;

COMMENT ON TABLE intents IS 'v3: Persistent intent registry. Feeds MDCE and operator loop. No PII.';
COMMENT ON COLUMN intents.subject_hash IS 'Deterministic: sha256(subject_type|subject_fingerprint).';
COMMENT ON COLUMN intents.desired_state_json IS 'Deterministic target state for evaluation.';

ALTER TABLE intents ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_intents" ON intents FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 245_operator_skills_v3.sql
-- ExecutionOS v3 — Operator skills: action_family + safety_requirements for skill compiler.

ALTER TABLE operator_skills
  ADD COLUMN IF NOT EXISTS action_family TEXT NULL;

ALTER TABLE operator_skills
  ADD COLUMN IF NOT EXISTS safety_requirements JSONB NULL DEFAULT '{}';

ALTER TABLE operator_skills
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NULL;

UPDATE operator_skills SET updated_at = created_at WHERE updated_at IS NULL;
ALTER TABLE operator_skills ALTER COLUMN updated_at SET DEFAULT NOW();

COMMENT ON COLUMN operator_skills.action_family IS 'v3: Action family from coordination layer (update_state, repair_state, etc.).';
COMMENT ON COLUMN operator_skills.safety_requirements IS 'v3: { non_destructive_only: boolean, min_reliance: string }.';



-- ============================================

-- Migration: 246_intents_authority.sql
-- ExecutionOS v3.1 — Authority Layer. authority_granted gates autonomous operation.

ALTER TABLE intents
  ADD COLUMN IF NOT EXISTS authority_granted BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_intents_authority_active
  ON intents(organization_id, authority_granted, active)
  WHERE authority_granted = true AND active = true;

COMMENT ON COLUMN intents.authority_granted IS 'v3.1: true when user granted operator authority for this intent.';



-- ============================================

-- Migration: 247_skill_suggestions.sql
-- ExecutionOS v3.1 — Skill suggestions. Pending candidates from pattern observer. No PII.

CREATE TABLE IF NOT EXISTS skill_suggestions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  action_family TEXT NOT NULL,
  samples INT NOT NULL DEFAULT 0,
  conflicts INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_hash, action_family)
);

CREATE INDEX IF NOT EXISTS idx_skill_suggestions_org_status
  ON skill_suggestions(organization_id, status) WHERE status = 'pending';

COMMENT ON TABLE skill_suggestions IS 'v3.1: Candidate skills from pattern observer. Approved ones become operator_skills.';

ALTER TABLE skill_suggestions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_skill_suggestions" ON skill_suggestions FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 248_operator_approvals.sql
-- ExecutionOS v3.2 — Operator approvals. One inbox. De-duped. No PII beyond subject_fingerprint.

CREATE TABLE IF NOT EXISTS operator_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  intent_id UUID NULL REFERENCES intents(id) ON DELETE SET NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  approval_type TEXT NOT NULL
    CHECK (approval_type IN ('execute_step', 'enable_scope', 'confirm_once', 'destructive_step', 'connect_provider', 'upgrade_required')),
  requested_action_family TEXT NOT NULL,
  requested_action_key TEXT NULL,
  requested_plane TEXT NULL,
  request_idempotency_key TEXT NULL,
  reason_code TEXT NOT NULL,
  reason_statement TEXT NOT NULL CHECK (char_length(reason_statement) <= 140),
  explanation JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'denied', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_approvals_org_status_created
  ON operator_approvals(organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_operator_approvals_org_subject_status
  ON operator_approvals(organization_id, subject_hash, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_operator_approvals_dedupe
  ON operator_approvals(organization_id, subject_hash, approval_type, requested_action_family)
  WHERE status = 'pending';

COMMENT ON TABLE operator_approvals IS 'v3.2: Single approval inbox. De-duped by org+subject+type+action_family when pending.';

ALTER TABLE operator_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_approvals" ON operator_approvals
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_operator_approvals" ON operator_approvals
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
CREATE POLICY "org_members_insert_operator_approvals" ON operator_approvals
  FOR INSERT TO authenticated
  WITH CHECK (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
CREATE POLICY "org_members_update_operator_approvals" ON operator_approvals
  FOR UPDATE TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));



-- ============================================

-- Migration: 249_life_areas.sql
-- ExecutionOS v3.3 — Life areas. Work | Personal | Finance | Support. No org in user mental model.

CREATE TYPE life_area_type AS ENUM ('work', 'personal', 'finance', 'support', 'custom');

CREATE TABLE IF NOT EXISTS life_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  area_type life_area_type NOT NULL DEFAULT 'work',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_life_areas_org ON life_areas(organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_life_areas_org_type ON life_areas(organization_id, area_type);

CREATE TABLE IF NOT EXISTS intent_life_area (
  intent_id UUID NOT NULL REFERENCES intents(id) ON DELETE CASCADE,
  life_area_id UUID NOT NULL REFERENCES life_areas(id) ON DELETE CASCADE,
  PRIMARY KEY (intent_id)
);

CREATE INDEX IF NOT EXISTS idx_intent_life_area_life_area ON intent_life_area(life_area_id);

COMMENT ON TABLE life_areas IS 'v3.3: Work, Personal, Finance, Support. One row per (org, area_type).';
COMMENT ON TABLE intent_life_area IS 'v3.3: Intent belongs to one life area.';

ALTER TABLE life_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_life_areas" ON life_areas FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_life_areas" ON life_areas FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

ALTER TABLE intent_life_area ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_intent_life_area" ON intent_life_area FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_intent_life_area" ON intent_life_area FOR SELECT TO authenticated
  USING (life_area_id IN (SELECT id FROM life_areas WHERE organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())));

-- Create 4 standard areas when org is created
CREATE OR REPLACE FUNCTION create_default_life_areas_for_org()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO life_areas (organization_id, name, area_type)
  VALUES
    (NEW.id, 'Work', 'work'),
    (NEW.id, 'Personal', 'personal'),
    (NEW.id, 'Finance', 'finance'),
    (NEW.id, 'Support', 'support')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_create_default_life_areas ON organizations;
CREATE TRIGGER trigger_create_default_life_areas
  AFTER INSERT ON organizations
  FOR EACH ROW EXECUTE FUNCTION create_default_life_areas_for_org();

-- Backfill: create default life_areas for existing orgs that have none
INSERT INTO life_areas (organization_id, name, area_type)
SELECT o.id, v.name, v.area_type::life_area_type
FROM organizations o
CROSS JOIN (VALUES
  ('Work', 'work'),
  ('Personal', 'personal'),
  ('Finance', 'finance'),
  ('Support', 'support')
) AS v(name, area_type)
WHERE NOT EXISTS (SELECT 1 FROM life_areas la WHERE la.organization_id = o.id)
ON CONFLICT (organization_id, area_type) DO NOTHING;



-- ============================================

-- Migration: 250_approval_scope_authority_grants.sql
-- ExecutionOS v3.3 — Approval scope (single_step | action_family | intent | life_area) and authority grants.

CREATE TYPE operator_approval_scope AS ENUM ('single_step', 'action_family', 'intent', 'life_area');

ALTER TABLE operator_approvals
  ADD COLUMN IF NOT EXISTS approval_scope operator_approval_scope NOT NULL DEFAULT 'single_step';

CREATE TABLE IF NOT EXISTS operator_authority_grants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT,
  action_family TEXT NOT NULL,
  scope_level TEXT NOT NULL CHECK (scope_level IN ('intent', 'life_area')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_authority_grants_org ON operator_authority_grants(organization_id);
CREATE INDEX IF NOT EXISTS idx_operator_authority_grants_subject ON operator_authority_grants(organization_id, subject_hash, action_family);
CREATE INDEX IF NOT EXISTS idx_operator_authority_grants_family ON operator_authority_grants(organization_id, action_family);

COMMENT ON COLUMN operator_approvals.approval_scope IS 'v3.3: single_step (default) | action_family | intent | life_area.';
COMMENT ON TABLE operator_authority_grants IS 'v3.3: Stored grants so operator loop skips creating repeat approvals for same action_family.';

ALTER TABLE operator_authority_grants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_authority_grants" ON operator_authority_grants
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_operator_authority_grants" ON operator_authority_grants
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

-- Reauth handoff: one-time code for mobile → desktop continue
CREATE TABLE IF NOT EXISTS operator_handoff_codes (
  code TEXT PRIMARY KEY,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  redirect_url TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '15 minutes'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_operator_handoff_expires ON operator_handoff_codes(expires_at);
ALTER TABLE operator_handoff_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_handoff" ON operator_handoff_codes FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 251_operator_goals.sql
-- ExecutionOS v3.4 — Goals. Cross-subject orchestration. Goal is parent; intents are children.

CREATE TYPE operator_goal_type AS ENUM (
  'billing_access',
  'support_resolution',
  'deployment_health',
  'lead_response',
  'custom'
);

CREATE TABLE IF NOT EXISTS operator_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  goal_type operator_goal_type NOT NULL DEFAULT 'custom',
  description TEXT NOT NULL,
  life_area_id UUID NOT NULL REFERENCES life_areas(id) ON DELETE CASCADE,
  approval_mode TEXT NOT NULL DEFAULT 'confirm_once'
    CHECK (approval_mode IN ('auto', 'confirm_once', 'always_confirm')),
  active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_goals_org ON operator_goals(organization_id);
CREATE INDEX IF NOT EXISTS idx_operator_goals_org_active ON operator_goals(organization_id, active) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_operator_goals_life_area ON operator_goals(life_area_id);

CREATE TABLE IF NOT EXISTS goal_bindings (
  goal_id UUID NOT NULL REFERENCES operator_goals(id) ON DELETE CASCADE,
  intent_id UUID NOT NULL REFERENCES intents(id) ON DELETE CASCADE,
  PRIMARY KEY (goal_id, intent_id)
);

CREATE INDEX IF NOT EXISTS idx_goal_bindings_goal ON goal_bindings(goal_id);
CREATE INDEX IF NOT EXISTS idx_goal_bindings_intent ON goal_bindings(intent_id);

COMMENT ON TABLE operator_goals IS 'v3.4: Goal-based orchestration. Parent of intents.';
COMMENT ON TABLE goal_bindings IS 'v3.4: Goal → intent bindings.';

ALTER TABLE operator_goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_goals" ON operator_goals FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_operator_goals" ON operator_goals FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

ALTER TABLE goal_bindings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_goal_bindings" ON goal_bindings FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_goal_bindings" ON goal_bindings FOR SELECT TO authenticated
  USING (goal_id IN (SELECT id FROM operator_goals WHERE organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())));



-- ============================================

-- Migration: 252_surface_observers.sql
-- ExecutionOS v3.5 — Surface observers. Read-only. No PII. Suggest via approvals only.

CREATE TYPE operator_surface_observer_type AS ENUM (
  'stripe_dashboard',
  'support_queue',
  'repo_health',
  'inbox_monitor',
  'browser_pattern',
  'generic_connector'
);

CREATE TABLE IF NOT EXISTS operator_surface_observers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  observer_type operator_surface_observer_type NOT NULL,
  subject_hash TEXT NULL,
  state_snapshot_hash TEXT NOT NULL DEFAULT '',
  anomaly_score NUMERIC NOT NULL DEFAULT 0,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_anomaly_at TIMESTAMPTZ NULL,
  suggestion_generated BOOLEAN NOT NULL DEFAULT false,
  last_stabilized_feed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, observer_type)
);

CREATE INDEX IF NOT EXISTS idx_surface_observers_org_type
  ON operator_surface_observers(organization_id, observer_type);
CREATE INDEX IF NOT EXISTS idx_surface_observers_org_anomaly
  ON operator_surface_observers(organization_id, anomaly_score DESC);

COMMENT ON TABLE operator_surface_observers IS 'v3.5: Read-only surface observers. Never execute. Suggest via Approval Inbox only.';

-- Goal created via observer suggestion (for "Observed automatically" badge)
ALTER TABLE operator_goals ADD COLUMN IF NOT EXISTS created_via_observer BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN operator_goals.created_via_observer IS 'v3.5: Set when goal was created from observer suggest_goal approval.';

ALTER TABLE operator_surface_observers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_surface_observers" ON operator_surface_observers FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_surface_observers" ON operator_surface_observers FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

-- Allow suggest_goal approval type for observer-driven suggestions
ALTER TABLE operator_approvals DROP CONSTRAINT IF EXISTS operator_approvals_approval_type_check;
ALTER TABLE operator_approvals ADD CONSTRAINT operator_approvals_approval_type_check
  CHECK (approval_type IN (
    'execute_step', 'enable_scope', 'confirm_once', 'destructive_step',
    'connect_provider', 'upgrade_required', 'suggest_goal'
  ));



-- ============================================

-- Migration: 260_responsibility_contracts.sql
-- ExecutionOS V4 — Responsibility contracts. Goals and intents derived internally.

CREATE TYPE responsibility_scope_type AS ENUM ('life_area', 'subject', 'action_family');
CREATE TYPE responsibility_authority_level AS ENUM ('monitor', 'maintain', 'repair', 'optimize');
CREATE TYPE responsibility_escalation_mode AS ENUM ('none', 'notify', 'block');

CREATE TABLE IF NOT EXISTS responsibility_contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  scope_type responsibility_scope_type NOT NULL,
  scope_hash TEXT NOT NULL,
  authority_level responsibility_authority_level NOT NULL DEFAULT 'monitor',
  auto_authority BOOLEAN NOT NULL DEFAULT false,
  escalation_mode responsibility_escalation_mode NOT NULL DEFAULT 'notify',
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_responsibility_contracts_org ON responsibility_contracts(organization_id);
CREATE INDEX IF NOT EXISTS idx_responsibility_contracts_org_scope ON responsibility_contracts(organization_id, scope_hash);
CREATE INDEX IF NOT EXISTS idx_responsibility_contracts_active ON responsibility_contracts(active) WHERE active = true;

COMMENT ON TABLE responsibility_contracts IS 'V4: Persistent responsibility contracts. Goals/intents derived from these.';

ALTER TABLE responsibility_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_responsibility_contracts" ON responsibility_contracts FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_responsibility_contracts" ON responsibility_contracts FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));



-- ============================================

-- Migration: 261_subject_fragility.sql
-- ExecutionOS V4 — Subject fragility. Internal only. Never publicly exposed by default.

CREATE TABLE IF NOT EXISTS subject_fragility (
  subject_hash TEXT PRIMARY KEY,
  fragility_score NUMERIC NOT NULL DEFAULT 0,
  drift_count_30d INTEGER NOT NULL DEFAULT 0,
  conflict_rate NUMERIC NOT NULL DEFAULT 0,
  approval_frequency NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subject_fragility_score ON subject_fragility(fragility_score DESC);

COMMENT ON TABLE subject_fragility IS 'V4: Internal fragility scoring. Used for observer cadence and contract suggestions.';

ALTER TABLE subject_fragility ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_subject_fragility" ON subject_fragility FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 262_cross_org_responsibility_links.sql
-- ExecutionOS V4 — Cross-org responsibility links. No other org identity exposed.

CREATE TABLE IF NOT EXISTS cross_org_responsibility_links (
  subject_hash TEXT NOT NULL,
  org_id_hash TEXT NOT NULL,
  contract_level TEXT NOT NULL DEFAULT 'reconcile',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (subject_hash, org_id_hash)
);

CREATE INDEX IF NOT EXISTS idx_cross_org_links_subject ON cross_org_responsibility_links(subject_hash);

COMMENT ON TABLE cross_org_responsibility_links IS 'V4: When clearing reference accessed by new org, suggest reconciliation. Never expose other org identity.';

ALTER TABLE cross_org_responsibility_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_cross_org_links" ON cross_org_responsibility_links FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 263_operator_goals_contract_id.sql
-- ExecutionOS V4 — Link goals to responsibility contracts (derived goals).

ALTER TABLE operator_goals ADD COLUMN IF NOT EXISTS responsibility_contract_id UUID NULL REFERENCES responsibility_contracts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_operator_goals_contract ON operator_goals(responsibility_contract_id) WHERE responsibility_contract_id IS NOT NULL;
COMMENT ON COLUMN operator_goals.responsibility_contract_id IS 'V4: When set, goal was derived from this responsibility contract.';



-- ============================================

-- Migration: 264_observer_suggestion_cooldown.sql
-- ExecutionOS V4 — One suggestion per surface per 24h.

ALTER TABLE operator_surface_observers ADD COLUMN IF NOT EXISTS last_suggestion_created_at TIMESTAMPTZ NULL;
COMMENT ON COLUMN operator_surface_observers.last_suggestion_created_at IS 'V4: When last suggest_goal approval was created for this observer. Cooldown 24h.';



-- ============================================

-- Migration: 265_agent_execution_tokens.sql
-- ExecutionOS V4 — Agent execution tokens. Short-lived; no secrets.

CREATE TABLE IF NOT EXISTS agent_execution_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  proposed_action_key TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes')
);

CREATE INDEX IF NOT EXISTS idx_agent_execution_tokens_expires ON agent_execution_tokens(expires_at);

COMMENT ON TABLE agent_execution_tokens IS 'V4: Short-lived tokens for agent execute-with-verification. No secrets.';

ALTER TABLE agent_execution_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_agent_execution_tokens" ON agent_execution_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 270_command_requests.sql
-- ExecutionOS V5 — Command requests. Append-only. strict = no raw_text.

CREATE TYPE command_request_status AS ENUM (
  'received', 'planning', 'awaiting_approval', 'executing', 'completed', 'blocked', 'failed'
);
CREATE TYPE command_privacy_mode AS ENUM ('strict', 'standard');

CREATE TABLE IF NOT EXISTS command_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  device_id UUID NULL,
  text_hash TEXT NOT NULL,
  raw_text TEXT NULL,
  privacy_mode command_privacy_mode NOT NULL DEFAULT 'strict',
  status command_request_status NOT NULL DEFAULT 'received',
  proposed_plan_hash TEXT NULL,
  execution_event_id UUID NULL,
  intent_id UUID NULL REFERENCES intents(id) ON DELETE SET NULL,
  approval_id UUID NULL REFERENCES operator_approvals(id) ON DELETE SET NULL,
  explanation JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_command_requests_org_created ON command_requests(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_command_requests_text_hash ON command_requests(text_hash);

COMMENT ON TABLE command_requests IS 'V5: One-line command intake. strict = no raw_text.';

ALTER TABLE command_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_command_requests" ON command_requests FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_command_requests" ON command_requests FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));



-- ============================================

-- Migration: 271_operator_sessions.sql
-- ExecutionOS V5 — Operator sessions. Multi-step over time.

CREATE TYPE operator_session_status AS ENUM ('active', 'paused', 'completed', 'blocked', 'expired');

CREATE TABLE IF NOT EXISTS operator_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  status operator_session_status NOT NULL DEFAULT 'active',
  current_subject_hash TEXT NULL,
  last_command_request_id UUID NULL REFERENCES command_requests(id) ON DELETE SET NULL,
  last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_sessions_org_status ON operator_sessions(organization_id, status);

COMMENT ON TABLE operator_sessions IS 'V5: Continue safely without user babysitting.';

ALTER TABLE operator_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_sessions" ON operator_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_operator_sessions" ON operator_sessions FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));



-- ============================================

-- Migration: 272_browser_tasks.sql
-- ExecutionOS V5 — Browser tasks. Controlled browser automation plane.

CREATE TYPE browser_task_status AS ENUM ('queued', 'running', 'needs_user_action', 'completed', 'failed', 'expired');

CREATE TABLE IF NOT EXISTS browser_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  target_system TEXT NOT NULL,
  action_family TEXT NOT NULL,
  status browser_task_status NOT NULL DEFAULT 'queued',
  step_limit INTEGER NOT NULL DEFAULT 10,
  idempotency_key TEXT NOT NULL,
  required_scopes JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_browser_tasks_org_status ON browser_tasks(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_browser_tasks_device_status ON browser_tasks(device_id, status);

COMMENT ON TABLE browser_tasks IS 'V5: Controlled sidecar browser automation. No PII; URLs hashed or domain+path only.';

ALTER TABLE browser_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_browser_tasks" ON browser_tasks FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 273_command_requests_execution_event_id_text.sql
-- V5.1 — Store public execution_event_id (TEXT) for share loop. Was UUID.
ALTER TABLE command_requests
  ALTER COLUMN execution_event_id TYPE TEXT USING (execution_event_id::TEXT);



-- ============================================

-- Migration: 274_dev_workspace_profile.sql
-- V5.1 — Add dev_workspace to subject_profiles. Cursor/dev execution profile.

ALTER TABLE subject_profiles DROP CONSTRAINT IF EXISTS subject_profiles_profile_type_check;
ALTER TABLE subject_profiles ADD CONSTRAINT subject_profiles_profile_type_check
  CHECK (profile_type IN ('payments_profile', 'subscription_profile', 'logistics_profile', 'support_profile', 'billing_profile', 'dev_workspace'));

COMMENT ON COLUMN subject_profiles.profile_type IS 'V5.1: dev_workspace added for Cursor/dev execution. Systems: cursor, github, local_runtime. Action families: update_state, repair_state, comment_only.';



-- ============================================

-- Migration: 274_growth_events.sql
-- V5.2 — Growth metrics. No PII. Minimal analytics.

CREATE TABLE IF NOT EXISTS growth_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  event_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_growth_events_org_hash ON growth_events(org_id_hash);
CREATE INDEX IF NOT EXISTS idx_growth_events_type ON growth_events(event_type);
CREATE INDEX IF NOT EXISTS idx_growth_events_created ON growth_events(created_at DESC);

COMMENT ON TABLE growth_events IS 'V5.2: Growth metrics. No PII. org_id_hash only.';

ALTER TABLE growth_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_growth_events" ON growth_events FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 275_v6_execution_jobs_isolation.sql
-- V6 — Execution Jobs Isolation with Subject Hash
-- Only 1 running job per subject_hash
-- Concurrency limits by tier
-- Failed >3 attempts → dead_letter

CREATE TABLE IF NOT EXISTS execution_jobs_v6 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'dead_letter')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  execution_event_id TEXT,
  plane_type TEXT,
  action_family TEXT,
  CONSTRAINT unique_running_per_subject UNIQUE (subject_hash, status) WHERE status = 'running'
);

CREATE INDEX idx_execution_jobs_v6_org_id ON execution_jobs_v6(organization_id);
CREATE INDEX idx_execution_jobs_v6_subject_hash ON execution_jobs_v6(subject_hash);
CREATE INDEX idx_execution_jobs_v6_status ON execution_jobs_v6(status);
CREATE INDEX idx_execution_jobs_v6_created_at ON execution_jobs_v6(created_at DESC);

-- Dead letter table
CREATE TABLE IF NOT EXISTS execution_dead_letters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT NOT NULL,
  execution_job_id UUID REFERENCES execution_jobs_v6(id),
  attempt_count INTEGER NOT NULL,
  last_error_code TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  execution_event_id TEXT,
  plane_type TEXT,
  action_family TEXT
);

CREATE INDEX idx_execution_dead_letters_org_id ON execution_dead_letters(organization_id);
CREATE INDEX idx_execution_dead_letters_subject_hash ON execution_dead_letters(subject_hash);
CREATE INDEX idx_execution_dead_letters_created_at ON execution_dead_letters(created_at DESC);

-- Execution metrics table (org_id_hash only, no PII)
CREATE TABLE IF NOT EXISTS execution_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  execution_duration_ms INTEGER NOT NULL,
  plane_type TEXT NOT NULL,
  success BOOLEAN NOT NULL,
  timeout BOOLEAN NOT NULL DEFAULT false,
  retry_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_metrics_org_hash ON execution_metrics(org_id_hash);
CREATE INDEX idx_execution_metrics_created_at ON execution_metrics(created_at DESC);
CREATE INDEX idx_execution_metrics_plane_type ON execution_metrics(plane_type);

COMMENT ON TABLE execution_jobs_v6 IS 'V6 execution jobs with subject_hash isolation and concurrency limits';
COMMENT ON TABLE execution_dead_letters IS 'Failed executions moved to dead letter after >3 attempts';
COMMENT ON TABLE execution_metrics IS 'Execution observability metrics (org_id_hash only, no PII)';



-- ============================================

-- Migration: 276_v6_browser_selector_registry.sql
-- V6 — Browser Selector Registry
-- Only predefined selector templates per system
-- Reject free-form CSS selectors

CREATE TABLE IF NOT EXISTS browser_selector_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_system TEXT NOT NULL,
  selector_template TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_browser_selector_registry_target_system ON browser_selector_registry(target_system);

-- Predefined selectors for common systems
INSERT INTO browser_selector_registry (target_system, selector_template, description) VALUES
  ('stripe', 'button[data-testid="submit"]', 'Stripe submit button'),
  ('stripe', 'input[name="email"]', 'Stripe email input'),
  ('jira', 'button[data-testid="issue-create"]', 'Jira create issue button'),
  ('jira', 'input[id="summary"]', 'Jira summary input'),
  ('slack', 'button[data-qa="message_input_send_button"]', 'Slack send button'),
  ('slack', 'div[data-qa="message_input"]', 'Slack message input'),
  ('gmail', 'div[role="button"][aria-label*="Compose"]', 'Gmail compose button'),
  ('gmail', 'textarea[name="to"]', 'Gmail recipient input'),
  ('github', 'button[data-testid="submit-button"]', 'GitHub submit button'),
  ('github', 'input[name="title"]', 'GitHub title input')
ON CONFLICT DO NOTHING;

COMMENT ON TABLE browser_selector_registry IS 'V6 predefined selector templates per system (no free-form CSS)';



-- ============================================

-- Migration: 277_v6_runtime_execution_logs.sql
-- V6 — Runtime Execution Logs
-- Track runtime node executions

CREATE TABLE IF NOT EXISTS runtime_execution_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  command_type TEXT NOT NULL CHECK (command_type IN ('RUN_TESTS', 'APPLY_PATCH', 'GIT_COMMIT', 'GIT_PUSH', 'CREATE_PR')),
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed', 'timeout')),
  duration_ms INTEGER,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  execution_event_id TEXT
);

CREATE INDEX idx_runtime_execution_logs_org_id ON runtime_execution_logs(organization_id);
CREATE INDEX idx_runtime_execution_logs_command_type ON runtime_execution_logs(command_type);
CREATE INDEX idx_runtime_execution_logs_created_at ON runtime_execution_logs(created_at DESC);

COMMENT ON TABLE runtime_execution_logs IS 'V6 runtime node execution logs (only predefined commands)';



-- ============================================

-- Migration: 278_v6_org_data_settings.sql
-- V6 — Organization Data Settings
-- Retention, export, audit settings

CREATE TABLE IF NOT EXISTS org_data_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL UNIQUE REFERENCES organizations(id) ON DELETE CASCADE,
  retention_days INTEGER NOT NULL DEFAULT 90,
  export_enabled BOOLEAN NOT NULL DEFAULT false,
  audit_enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_org_data_settings_org_id ON org_data_settings(organization_id);

COMMENT ON TABLE org_data_settings IS 'V6 organization data retention and privacy settings';



-- ============================================

-- Migration: 279_v6_org_roles.sql
-- V6 — Organization Roles (RBAC)
-- owner, admin, operator, viewer

CREATE TABLE IF NOT EXISTS org_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'operator', 'viewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, user_id)
);

CREATE INDEX idx_org_roles_org_id ON org_roles(organization_id);
CREATE INDEX idx_org_roles_user_id ON org_roles(user_id);
CREATE INDEX idx_org_roles_role ON org_roles(role);

COMMENT ON TABLE org_roles IS 'V6 role-based access control for organizations';



-- ============================================

-- Migration: 280_v6_execution_tokens.sql
-- V6 — Execution Token Single-Use Enforcement
-- execution_token must be single-use

CREATE TABLE IF NOT EXISTS execution_tokens_used (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_token TEXT NOT NULL UNIQUE,
  execution_event_id TEXT,
  used_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_tokens_used_token ON execution_tokens_used(execution_token);
CREATE INDEX idx_execution_tokens_used_event_id ON execution_tokens_used(execution_event_id);

COMMENT ON TABLE execution_tokens_used IS 'V6 single-use execution token tracking';



-- ============================================

-- Migration: 281_v6_first_command_metrics.sql
-- V6 — First Command Metrics
-- Track first_command_success_rate

CREATE TABLE IF NOT EXISTS first_command_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  success BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_first_command_metrics_org_hash ON first_command_metrics(org_id_hash);
CREATE INDEX idx_first_command_metrics_created_at ON first_command_metrics(created_at DESC);

COMMENT ON TABLE first_command_metrics IS 'V6 first command success rate tracking (org_id_hash only, no PII)';



-- ============================================

-- Migration: 282_v7_org_profile_type.sql
-- V7 — Organization Profile Type
-- solo | business | enterprise
-- Default new orgs = solo

ALTER TABLE organizations ADD COLUMN IF NOT EXISTS profile_type TEXT DEFAULT 'solo' CHECK (profile_type IN ('solo', 'business', 'enterprise'));

CREATE INDEX IF NOT EXISTS idx_organizations_profile_type ON organizations(profile_type);

COMMENT ON COLUMN organizations.profile_type IS 'V7 organization profile type: solo (default), business, or enterprise';



-- ============================================

-- Migration: 283_v7_authority_magic_shown.sql
-- V7 — Authority Magic Shown Tracking
-- Track which action_families have shown the magic banner

CREATE TABLE IF NOT EXISTS authority_magic_shown (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  action_family TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, action_family)
);

CREATE INDEX idx_authority_magic_shown_org_id ON authority_magic_shown(organization_id);
CREATE INDEX idx_authority_magic_shown_action_family ON authority_magic_shown(action_family);

COMMENT ON TABLE authority_magic_shown IS 'V7 tracks which action_families have shown authority magic banner';



-- ============================================

-- Migration: 284_v8_execution_metrics.sql
-- V8 — Execution Metrics Table
-- Observability layer

CREATE TABLE IF NOT EXISTS execution_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id TEXT,
  org_id_hash TEXT NOT NULL,
  plane TEXT NOT NULL,
  duration_ms INTEGER NOT NULL,
  success BOOLEAN NOT NULL,
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_execution_metrics_org_hash ON execution_metrics(org_id_hash);
CREATE INDEX idx_execution_metrics_plane ON execution_metrics(plane);
CREATE INDEX idx_execution_metrics_created_at ON execution_metrics(created_at DESC);
CREATE INDEX idx_execution_metrics_success ON execution_metrics(success);

COMMENT ON TABLE execution_metrics IS 'V8 execution observability metrics (org_id_hash only, no PII)';



-- ============================================

-- Migration: 285_v8_runtime_execution_audit.sql
-- V8 — Runtime Execution Audit
-- Never store raw output publicly

CREATE TABLE IF NOT EXISTS runtime_execution_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  command_enum TEXT NOT NULL CHECK (command_enum IN ('npm_test', 'git_status', 'git_add_commit', 'git_push', 'patch_apply')),
  duration_ms INTEGER NOT NULL,
  exit_code INTEGER,
  truncated_output_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_runtime_execution_audit_org_hash ON runtime_execution_audit(org_id_hash);
CREATE INDEX idx_runtime_execution_audit_command ON runtime_execution_audit(command_enum);
CREATE INDEX idx_runtime_execution_audit_created_at ON runtime_execution_audit(created_at DESC);

COMMENT ON TABLE runtime_execution_audit IS 'V8 runtime execution audit (no raw output, only hash)';



-- ============================================

-- Migration: 286_v8_org_weekly_summaries.sql
-- V8 — Organization Weekly Summaries
-- Retention engine data

CREATE TABLE IF NOT EXISTS org_weekly_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  week_start_date DATE NOT NULL,
  tasks_completed INTEGER NOT NULL DEFAULT 0,
  drifts_prevented INTEGER NOT NULL DEFAULT 0,
  stability_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  authority_upgrades INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, week_start_date)
);

CREATE INDEX idx_org_weekly_summaries_org_id ON org_weekly_summaries(organization_id);
CREATE INDEX idx_org_weekly_summaries_week_start ON org_weekly_summaries(week_start_date DESC);

COMMENT ON TABLE org_weekly_summaries IS 'V8 weekly stability summaries for retention engine';



-- ============================================

-- Migration: 287_v8_public_rate_limits.sql
-- V8 — Public Rate Limits Table
-- Track rate limits for public endpoints

CREATE TABLE IF NOT EXISTS public_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_public_rate_limits_ip_hash_endpoint ON public_rate_limits(ip_hash, endpoint);
CREATE INDEX idx_public_rate_limits_created_at ON public_rate_limits(created_at DESC);

-- Cleanup old entries (older than 1 hour)
CREATE OR REPLACE FUNCTION cleanup_old_rate_limits()
RETURNS void AS $$
BEGIN
  DELETE FROM public_rate_limits
  WHERE created_at < NOW() - INTERVAL '1 hour';
END;
$$ LANGUAGE plpgsql;

COMMENT ON TABLE public_rate_limits IS 'V8 public endpoint rate limiting (ip_hash only, no PII)';



-- ============================================

-- Migration: 288_v8_first_command_metrics.sql
-- V8 — First Command Metrics Table
-- Track first command success rate

CREATE TABLE IF NOT EXISTS first_command_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  success BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_first_command_metrics_org_hash ON first_command_metrics(org_id_hash);
CREATE INDEX idx_first_command_metrics_created_at ON first_command_metrics(created_at DESC);
CREATE INDEX idx_first_command_metrics_success ON first_command_metrics(success);

COMMENT ON TABLE first_command_metrics IS 'V8 first command success tracking (org_id_hash only, no PII)';



-- ============================================

-- Migration: 288_v9_approval_types.sql
-- V9 — Add new approval types for command pipeline
-- clarify_command, connect_provider, pair_device, install_runtime_node

ALTER TABLE operator_approvals
  DROP CONSTRAINT IF EXISTS operator_approvals_approval_type_check;

ALTER TABLE operator_approvals
  ADD CONSTRAINT operator_approvals_approval_type_check
  CHECK (approval_type IN (
    'execute_step',
    'enable_scope',
    'confirm_once',
    'destructive_step',
    'connect_provider',
    'upgrade_required',
    'suggest_goal',
    'allow_operator',
    'clarify_command',
    'pair_device',
    'install_runtime_node'
  ));

COMMENT ON COLUMN operator_approvals.approval_type IS 'V9: Added clarify_command, pair_device, install_runtime_node';



-- ============================================

-- Migration: 289_v11_chaos_hardening.sql
-- V11 — Chaos Hardening Tables
-- Domain template disabled tracking, security events, feed entries

-- Domain template disabled tracking
CREATE TABLE IF NOT EXISTS domain_template_disabled (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  disabled_until TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_domain_template_disabled_org_domain ON domain_template_disabled(organization_id, domain);
CREATE INDEX IF NOT EXISTS idx_domain_template_disabled_until ON domain_template_disabled(disabled_until);

COMMENT ON TABLE domain_template_disabled IS 'V11: Tracks disabled domain templates after layout drift';

-- Security events (hashed org_id only, no PII)
CREATE TABLE IF NOT EXISTS security_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL,
  event_type TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_events_org_hash ON security_events(org_id_hash);
CREATE INDEX IF NOT EXISTS idx_security_events_type ON security_events(event_type);
CREATE INDEX IF NOT EXISTS idx_security_events_created_at ON security_events(created_at DESC);

COMMENT ON TABLE security_events IS 'V11: Security event audit (org_id_hash only, no PII)';

-- Feed entries (for stability improvements and drift prevention)
CREATE TABLE IF NOT EXISTS feed_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('stability_improved', 'drift_prevented', 'system_notice')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feed_entries_org_subject ON feed_entries(organization_id, subject_hash);
CREATE INDEX IF NOT EXISTS idx_feed_entries_type ON feed_entries(entry_type);
CREATE INDEX IF NOT EXISTS idx_feed_entries_created_at ON feed_entries(created_at DESC);

COMMENT ON TABLE feed_entries IS 'V11: Rate-limited feed entries for stability and drift prevention';



-- ============================================

-- Migration: 289_v13_3_suggest_autofix_approval_type.sql
-- V13.3 — Solo autopilot: add suggest_autofix approval type

ALTER TABLE operator_approvals
  DROP CONSTRAINT IF EXISTS operator_approvals_approval_type_check;

ALTER TABLE operator_approvals
  ADD CONSTRAINT operator_approvals_approval_type_check
  CHECK (approval_type IN (
    'execute_step',
    'enable_scope',
    'confirm_once',
    'destructive_step',
    'connect_provider',
    'upgrade_required',
    'suggest_goal',
    'suggest_autofix',
    'allow_operator',
    'clarify_command',
    'pair_device',
    'install_runtime_node'
  ));

COMMENT ON COLUMN operator_approvals.approval_type IS 'V13.3: Added suggest_autofix for solo autopilot';



-- ============================================

-- Migration: 290_v12_template_health.sql
-- V12 — Browser Template Health Monitor
-- Auto-disables templates with >20% failure rate

CREATE TABLE IF NOT EXISTS browser_template_health (
  domain TEXT PRIMARY KEY,
  failure_count_1h INTEGER NOT NULL DEFAULT 0,
  total_count_1h INTEGER NOT NULL DEFAULT 0,
  disabled BOOLEAN NOT NULL DEFAULT false,
  disabled_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_browser_template_health_disabled ON browser_template_health(disabled);
CREATE INDEX IF NOT EXISTS idx_browser_template_health_updated_at ON browser_template_health(updated_at DESC);

COMMENT ON TABLE browser_template_health IS 'V12: Tracks browser template health and auto-disables failing templates';



-- ============================================

-- Migration: 291_v12_2_system_memory.sql
-- V12.2: System Usage Memory Table
-- Stores successful system usage to enable intelligent auto-selection

CREATE TABLE IF NOT EXISTS system_usage_memory (
  org_id TEXT NOT NULL,
  category TEXT NOT NULL,
  system_id TEXT NOT NULL,
  usage_count INTEGER NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confidence_score DECIMAL(3, 2) NOT NULL DEFAULT 0.5,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (org_id, category, system_id)
);

CREATE INDEX IF NOT EXISTS idx_system_memory_org_category ON system_usage_memory(org_id, category);
CREATE INDEX IF NOT EXISTS idx_system_memory_confidence ON system_usage_memory(org_id, category, confidence_score DESC);
CREATE INDEX IF NOT EXISTS idx_system_memory_last_used ON system_usage_memory(org_id, category, last_used_at DESC);

-- Never store tokens, secrets, or PII in this table
-- Only stores: org_id, category, system_id, usage metrics



-- ============================================

-- Migration: 292_v12_3_domain_context.sql
-- V12.3: Domain Context Cache Table
-- Stores minimal domain context for passive tab routing
-- Never stores URLs, query params, cookies, or session tokens

CREATE TABLE IF NOT EXISTS domain_context_cache (
  org_id TEXT NOT NULL,
  domain TEXT NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (org_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_domain_context_expires ON domain_context_cache(expires_at);

-- Auto-cleanup expired entries (run periodically)
-- DELETE FROM domain_context_cache WHERE expires_at < NOW();

-- Never store:
-- - Full URLs
-- - Query parameters
-- - Cookies
-- - Session tokens
-- - PII



-- ============================================

-- Migration: 300_v13_referral_code_owners.sql
-- V13 — Referral code to org attribution (no PII)

CREATE TABLE IF NOT EXISTS v13_referral_code_owners (
  referral_code TEXT PRIMARY KEY,
  org_id_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_v13_referral_code_owners_org_hash ON v13_referral_code_owners(org_id_hash);
COMMENT ON TABLE v13_referral_code_owners IS 'V13: maps referral code to org_id_hash for attribution';



-- ============================================

-- Migration: 301_v13_4_routines.sql
-- V13.4 — Time-based autopilot routines. Solo-first. No PII. Append-only runs.

CREATE TABLE IF NOT EXISTS operator_routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  routine_type TEXT NOT NULL
    CHECK (routine_type IN ('inbox_clean', 'billing_alignment', 'ticket_closure', 'dev_check', 'custom')),
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  schedule TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  approval_mode TEXT NOT NULL DEFAULT 'confirm_once'
    CHECK (approval_mode IN ('auto', 'confirm_once', 'always_confirm')),
  active BOOLEAN NOT NULL DEFAULT false,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  last_outcome TEXT
    CHECK (last_outcome IS NULL OR last_outcome IN ('no_action', 'created_approval', 'executed', 'blocked', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_routines_org_active ON operator_routines(organization_id, active);
CREATE INDEX IF NOT EXISTS idx_operator_routines_org_next ON operator_routines(organization_id, next_run_at);
CREATE INDEX IF NOT EXISTS idx_operator_routines_subject ON operator_routines(subject_hash);

COMMENT ON TABLE operator_routines IS 'V13.4: Recurring routines. Schedule normalized. No PII.';

ALTER TABLE operator_routines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_routines" ON operator_routines FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_operator_routines" ON operator_routines FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS routine_runs (
  id BIGSERIAL PRIMARY KEY,
  routine_id UUID NOT NULL REFERENCES operator_routines(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decision TEXT NOT NULL
    CHECK (decision IN ('no_action', 'created_approval', 'executed', 'blocked', 'failed')),
  reason_code TEXT,
  created_approval_id UUID,
  execution_event_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_routine_runs_routine ON routine_runs(routine_id);
CREATE INDEX IF NOT EXISTS idx_routine_runs_org_ran ON routine_runs(organization_id, ran_at DESC);

COMMENT ON TABLE routine_runs IS 'V13.4: Append-only routine run log. No PII. No raw text.';

ALTER TABLE routine_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_routine_runs" ON routine_runs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_routine_runs" ON routine_runs FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));



-- ============================================

-- Migration: 302_v13_4_routine_approval_types.sql
-- V13.4 — Routine approval types

ALTER TABLE operator_approvals
  DROP CONSTRAINT IF EXISTS operator_approvals_approval_type_check;

ALTER TABLE operator_approvals
  ADD CONSTRAINT operator_approvals_approval_type_check
  CHECK (approval_type IN (
    'execute_step',
    'enable_scope',
    'confirm_once',
    'destructive_step',
    'connect_provider',
    'upgrade_required',
    'suggest_goal',
    'suggest_autofix',
    'enable_routine',
    'clarify_routine',
    'routine_action_required',
    'allow_operator',
    'clarify_command',
    'pair_device',
    'install_runtime_node'
  ));

COMMENT ON COLUMN operator_approvals.approval_type IS 'V13.4: Added enable_routine, clarify_routine, routine_action_required';



-- ============================================

-- Migration: 303_v13_5_routine_templates.sql
-- V13.5 — Shareable routine templates. Public metadata only. No PII.

CREATE TABLE IF NOT EXISTS routine_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_code TEXT NOT NULL UNIQUE
    CHECK (char_length(template_code) >= 6 AND char_length(template_code) <= 16),
  template_type TEXT NOT NULL
    CHECK (template_type IN ('inbox_clean', 'billing_alignment', 'ticket_closure', 'dev_check', 'custom')),
  schedule TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  category TEXT NOT NULL
    CHECK (category IN ('email', 'billing', 'support', 'dev', 'deploy', 'general')),
  approval_mode TEXT NOT NULL
    CHECK (approval_mode IN ('confirm_once', 'always_confirm')),
  required_system_category TEXT NOT NULL,
  title TEXT NOT NULL CHECK (char_length(title) <= 40),
  summary TEXT NOT NULL CHECK (char_length(summary) <= 80),
  why TEXT NOT NULL CHECK (char_length(why) <= 120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by_org_hash TEXT,
  share_count INT NOT NULL DEFAULT 0,
  install_count INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_routine_templates_type ON routine_templates(template_type);
CREATE INDEX IF NOT EXISTS idx_routine_templates_category ON routine_templates(category);

COMMENT ON TABLE routine_templates IS 'V13.5: Public routine templates. No org_id, no subject_fingerprint.';

ALTER TABLE routine_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public_select_routine_templates" ON routine_templates FOR SELECT TO anon USING (true);
CREATE POLICY "public_select_routine_templates_authenticated" ON routine_templates FOR SELECT TO authenticated USING (true);
CREATE POLICY "service_role_routine_templates" ON routine_templates FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS routine_template_events (
  id BIGSERIAL PRIMARY KEY,
  template_code TEXT NOT NULL REFERENCES routine_templates(template_code) ON DELETE CASCADE,
  event_type TEXT NOT NULL
    CHECK (event_type IN ('viewed', 'copied', 'installed', 'install_failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  org_id_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_routine_template_events_code_created ON routine_template_events(template_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_routine_template_events_type_created ON routine_template_events(event_type, created_at DESC);

COMMENT ON TABLE routine_template_events IS 'V13.5: Append-only template events. org_id_hash only for installed/install_failed. Service_role only.';

ALTER TABLE routine_template_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_routine_template_events" ON routine_template_events FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 304_v13_5_pending_installs.sql
-- V13.5 — Pending template installs (resume after connect). Expired rows can be cleaned later; no cron required now.

CREATE TABLE IF NOT EXISTS pending_template_installs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  template_code TEXT NOT NULL REFERENCES routine_templates(template_code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes')
);

CREATE INDEX IF NOT EXISTS idx_pending_template_installs_org_created ON pending_template_installs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pending_template_installs_expires ON pending_template_installs(expires_at);

COMMENT ON TABLE pending_template_installs IS 'V13.5: Pending install after connect. No PII.';

ALTER TABLE pending_template_installs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pending_template_installs" ON pending_template_installs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_pending_installs" ON pending_template_installs FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
CREATE POLICY "org_members_delete_pending_installs" ON pending_template_installs FOR DELETE TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));



-- ============================================

-- Migration: 305_v13_6_template_directory.sql
-- V13.6 — Template directory, creator codes, quality, attribution. No PII.

-- 1) routine_templates extensions
ALTER TABLE routine_templates
  ADD COLUMN IF NOT EXISTS is_listed BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS quality_score INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_featured_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS creator_code TEXT NULL;

ALTER TABLE routine_templates
  DROP CONSTRAINT IF EXISTS routine_templates_quality_score_range;
ALTER TABLE routine_templates
  ADD CONSTRAINT routine_templates_quality_score_range CHECK (quality_score >= 0 AND quality_score <= 100);

ALTER TABLE routine_templates
  DROP CONSTRAINT IF EXISTS routine_templates_creator_code_format;
ALTER TABLE routine_templates
  ADD CONSTRAINT routine_templates_creator_code_format CHECK (
    creator_code IS NULL OR (
      char_length(creator_code) >= 6 AND char_length(creator_code) <= 16 AND creator_code ~ '^[A-Z0-9]+$'
    )
  );

CREATE INDEX IF NOT EXISTS idx_routine_templates_listed_category ON routine_templates(is_listed, category) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_routine_templates_listed_quality ON routine_templates(is_listed, quality_score DESC) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_routine_templates_creator_code ON routine_templates(creator_code) WHERE creator_code IS NOT NULL;

COMMENT ON COLUMN routine_templates.is_listed IS 'V13.6: false = hidden from directory, direct link still works.';
COMMENT ON COLUMN routine_templates.quality_score IS 'V13.6: 0..100 deterministic from events.';
COMMENT ON COLUMN routine_templates.creator_code IS 'V13.6: Safe alias, not org id.';

-- 2) creator_codes table (no public read)
CREATE TABLE IF NOT EXISTS creator_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id_hash TEXT NOT NULL UNIQUE,
  creator_code TEXT NOT NULL UNIQUE
    CHECK (char_length(creator_code) >= 6 AND char_length(creator_code) <= 16 AND creator_code ~ '^[A-Z0-9]+$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_creator_codes_org_hash ON creator_codes(org_id_hash);
CREATE INDEX IF NOT EXISTS idx_creator_codes_code ON creator_codes(creator_code);

COMMENT ON TABLE creator_codes IS 'V13.6: Org hash to creator code. Server-side only. No public RLS.';

ALTER TABLE creator_codes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_creator_codes" ON creator_codes FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 3) routine_template_events ref_code for attribution
ALTER TABLE routine_template_events
  ADD COLUMN IF NOT EXISTS ref_code TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_routine_template_events_ref_created ON routine_template_events(ref_code, created_at DESC) WHERE ref_code IS NOT NULL;

COMMENT ON COLUMN routine_template_events.ref_code IS 'V13.6: Creator/referral attribution; validated server-side.';



-- ============================================

-- Migration: 306_v13_7_packs.sql
-- V13.7 — Starter packs (bundles of routine templates). No PII.

CREATE TABLE IF NOT EXISTS pack_definitions (
  pack_code TEXT PRIMARY KEY
    CHECK (char_length(pack_code) >= 6 AND char_length(pack_code) <= 16 AND pack_code ~ '^[A-Z0-9]+$'),
  title TEXT NOT NULL CHECK (char_length(title) <= 40),
  summary TEXT NOT NULL CHECK (char_length(summary) <= 80),
  category TEXT NOT NULL CHECK (category IN ('billing', 'email', 'support', 'dev', 'general')),
  required_system_categories TEXT[] NOT NULL,
  template_codes TEXT[] NOT NULL,
  approval_mode TEXT NOT NULL DEFAULT 'confirm_once' CHECK (approval_mode IN ('confirm_once', 'always_confirm')),
  is_listed BOOLEAN NOT NULL DEFAULT true,
  install_count INT NOT NULL DEFAULT 0,
  share_count INT NOT NULL DEFAULT 0,
  creator_code TEXT NULL
    CHECK (creator_code IS NULL OR (char_length(creator_code) >= 6 AND char_length(creator_code) <= 16 AND creator_code ~ '^[A-Z0-9]+$')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE pack_definitions ADD CONSTRAINT pack_definitions_template_codes_length
  CHECK (array_length(template_codes, 1) >= 1 AND array_length(template_codes, 1) <= 6);

CREATE INDEX IF NOT EXISTS idx_pack_definitions_listed_category ON pack_definitions(is_listed, category) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_listed_install ON pack_definitions(is_listed, install_count DESC) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_creator_code ON pack_definitions(creator_code) WHERE creator_code IS NOT NULL;

COMMENT ON TABLE pack_definitions IS 'V13.7: Public pack metadata. No org_id, no subject fields.';

ALTER TABLE pack_definitions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public_select_pack_definitions" ON pack_definitions FOR SELECT TO anon USING (true);
CREATE POLICY "public_select_pack_definitions_auth" ON pack_definitions FOR SELECT TO authenticated USING (true);
CREATE POLICY "service_role_pack_definitions" ON pack_definitions FOR ALL TO service_role USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS pack_events (
  id BIGSERIAL PRIMARY KEY,
  pack_code TEXT NOT NULL REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('viewed', 'copied', 'installed', 'install_failed')),
  org_id_hash TEXT NULL,
  ref_code TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pack_events_pack_created ON pack_events(pack_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pack_events_type_created ON pack_events(event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pack_events_ref_created ON pack_events(ref_code, created_at DESC) WHERE ref_code IS NOT NULL;

COMMENT ON TABLE pack_events IS 'V13.7: Append-only. org_id_hash only for installed/install_failed. Service_role only.';

ALTER TABLE pack_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pack_events" ON pack_events FOR ALL TO service_role USING (true) WITH CHECK (true);



-- ============================================

-- Migration: 307_v13_7_pending_pack_installs.sql
-- V13.7 — Pending pack installs (resume after connect).

CREATE TABLE IF NOT EXISTS pending_pack_installs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  pack_code TEXT NOT NULL REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes')
);

CREATE INDEX IF NOT EXISTS idx_pending_pack_installs_org_created ON pending_pack_installs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pending_pack_installs_expires ON pending_pack_installs(expires_at);

COMMENT ON TABLE pending_pack_installs IS 'V13.7: Pending pack install after connect. No PII.';

ALTER TABLE pending_pack_installs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pending_pack_installs" ON pending_pack_installs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_pending_pack_installs" ON pending_pack_installs FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
CREATE POLICY "org_members_delete_pending_pack_installs" ON pending_pack_installs FOR DELETE TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));



-- ============================================

-- Migration: 308_v13_7_pack_approval_types.sql
-- V13.7 — Pack approval types

ALTER TABLE operator_approvals
  DROP CONSTRAINT IF EXISTS operator_approvals_approval_type_check;

ALTER TABLE operator_approvals
  ADD CONSTRAINT operator_approvals_approval_type_check
  CHECK (approval_type IN (
    'execute_step',
    'enable_scope',
    'confirm_once',
    'destructive_step',
    'connect_provider',
    'upgrade_required',
    'suggest_goal',
    'suggest_autofix',
    'enable_routine',
    'clarify_routine',
    'routine_action_required',
    'allow_operator',
    'clarify_command',
    'pair_device',
    'install_runtime_node',
    'pack_install_connect_required',
    'pack_install_needs_choice',
    'enable_pack'
  ));

COMMENT ON COLUMN operator_approvals.approval_type IS 'V13.7: Added pack_install_connect_required, pack_install_needs_choice, enable_pack';



-- ============================================

-- Migration: 309_v13_8_pack_trending.sql
-- V13.8 — Pack trending, featured, and public proof columns. Append-only / service_role only.

-- A) pack_trending_daily (materialized-ish)
CREATE TABLE IF NOT EXISTS pack_trending_daily (
  pack_code TEXT NOT NULL REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  day DATE NOT NULL,
  views INT NOT NULL DEFAULT 0,
  installs INT NOT NULL DEFAULT 0,
  shares INT NOT NULL DEFAULT 0,
  score INT NOT NULL DEFAULT 0,
  PRIMARY KEY (pack_code, day)
);

CREATE INDEX IF NOT EXISTS idx_pack_trending_daily_day_score ON pack_trending_daily(day, score DESC);

ALTER TABLE pack_trending_daily ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pack_trending_daily" ON pack_trending_daily FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE pack_trending_daily IS 'V13.8: Daily aggregates for trending. Service_role only.';

-- B) pack_featured (manual + auto list)
CREATE TABLE IF NOT EXISTS pack_featured (
  pack_code TEXT PRIMARY KEY REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  featured_rank INT NOT NULL DEFAULT 100,
  reason TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE pack_featured ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pack_featured" ON pack_featured FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE pack_featured IS 'V13.8: Featured packs. reason internal only.';

-- C) pack_definitions safe proof columns
ALTER TABLE pack_definitions ADD COLUMN IF NOT EXISTS last_installed_at TIMESTAMPTZ NULL;
ALTER TABLE pack_definitions ADD COLUMN IF NOT EXISTS installs_7d INT NOT NULL DEFAULT 0;
ALTER TABLE pack_definitions ADD COLUMN IF NOT EXISTS shares_7d INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_pack_definitions_installs_7d ON pack_definitions(installs_7d DESC) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_pack_definitions_shares_7d ON pack_definitions(shares_7d DESC) WHERE is_listed = true;

COMMENT ON COLUMN pack_definitions.last_installed_at IS 'V13.8: Last install event time.';
COMMENT ON COLUMN pack_definitions.installs_7d IS 'V13.8: Install count last 7 days.';
COMMENT ON COLUMN pack_definitions.shares_7d IS 'V13.8: Share/copy count last 7 days.';

