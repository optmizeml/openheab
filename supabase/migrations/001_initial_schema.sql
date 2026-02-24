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
