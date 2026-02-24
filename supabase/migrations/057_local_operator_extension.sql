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
