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
