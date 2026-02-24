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
