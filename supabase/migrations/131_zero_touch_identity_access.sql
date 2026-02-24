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
