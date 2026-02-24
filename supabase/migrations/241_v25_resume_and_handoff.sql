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
