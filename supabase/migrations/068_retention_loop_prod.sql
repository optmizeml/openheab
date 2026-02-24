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
