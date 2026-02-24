-- V14 — Assist Mode: optional context digests (no raw text)

CREATE TABLE IF NOT EXISTS assist_context_digests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL,
  domain_category TEXT NULL,
  digest_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assist_context_digests_device_created ON assist_context_digests(device_id, created_at DESC);

ALTER TABLE assist_context_digests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_assist_context_all" ON assist_context_digests
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE assist_context_digests IS 'V14: Minimal context digests from assist; no raw screenshots or text.';
