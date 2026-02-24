-- Mass Launch v1.0: onboarding pairing tokens, receipt lookup, throttled metric

-- ========== ONBOARDING PAIRING TOKENS ==========
-- Short-lived HMAC-signed tokens for sidecar/runtime pairing (replay protection via stored hash)
CREATE TABLE IF NOT EXISTS onboarding_pairing_tokens (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  token_hash TEXT NOT NULL UNIQUE,
  organization_id UUID NOT NULL,
  user_id UUID NOT NULL,
  allowed_usage TEXT[] NOT NULL DEFAULT ARRAY['sidecar_device_register', 'runtime_set_token'],
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_onboarding_pairing_tokens_org ON onboarding_pairing_tokens(organization_id);
CREATE INDEX IF NOT EXISTS idx_onboarding_pairing_tokens_expires ON onboarding_pairing_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_onboarding_pairing_tokens_token_hash ON onboarding_pairing_tokens(token_hash);

ALTER TABLE onboarding_pairing_tokens ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role onboarding_pairing_tokens" ON onboarding_pairing_tokens;
CREATE POLICY "Service role onboarding_pairing_tokens"
  ON onboarding_pairing_tokens FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Optional device label (max 32 chars) for sidecar_device_registrations
ALTER TABLE sidecar_device_registrations
  ADD COLUMN IF NOT EXISTS device_label TEXT NULL;
ALTER TABLE sidecar_device_registrations
  ADD CONSTRAINT sidecar_device_registrations_label_length CHECK (device_label IS NULL OR char_length(device_label) <= 32);

-- ========== RECEIPT LOOKUP BY HASH (for public receipt page) ==========
-- Store artifact_hash -> minimal receipt payload for GET /api/public/receipt/:hash
CREATE TABLE IF NOT EXISTS receipt_artifact_lookup (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
  artifact_hash TEXT NOT NULL UNIQUE,
  execution_event_id TEXT NULL,
  organization_id UUID NULL,
  state_finality TEXT NULL,
  state_canonical BOOLEAN NULL,
  state_reliance TEXT NULL,
  verify_event_url TEXT NULL,
  signature_valid BOOLEAN NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_receipt_artifact_lookup_hash ON receipt_artifact_lookup(artifact_hash);
CREATE INDEX IF NOT EXISTS idx_receipt_artifact_lookup_exec ON receipt_artifact_lookup(execution_event_id);

ALTER TABLE receipt_artifact_lookup ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role receipt_artifact_lookup" ON receipt_artifact_lookup;
CREATE POLICY "Service role receipt_artifact_lookup"
  ON receipt_artifact_lookup FOR ALL TO service_role USING (true) WITH CHECK (true);
