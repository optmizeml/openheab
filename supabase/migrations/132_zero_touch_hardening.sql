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
