-- V14 — Assist Mode: short-lived pairing codes (web shows code, desktop exchanges for token)

CREATE TABLE IF NOT EXISTS assist_pairing_codes (
  code TEXT PRIMARY KEY,
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assist_pairing_codes_expires ON assist_pairing_codes(expires_at);

ALTER TABLE assist_pairing_codes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_assist_pairing_codes_all" ON assist_pairing_codes
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE assist_pairing_codes IS 'V14: One-time pairing codes for assist device pairing.';
