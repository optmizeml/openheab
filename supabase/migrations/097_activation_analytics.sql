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
