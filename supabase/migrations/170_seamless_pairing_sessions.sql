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
