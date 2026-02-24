-- External Trust & Operational Reputation Layer — Reputation cache

CREATE TABLE IF NOT EXISTS org_reputation_cache (
  org_fingerprint TEXT PRIMARY KEY,
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  payload_json JSONB NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '5 minutes')
);

CREATE INDEX IF NOT EXISTS idx_org_reputation_cache_expires
  ON org_reputation_cache(expires_at);

ALTER TABLE org_reputation_cache ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read org_reputation_cache" ON org_reputation_cache;
CREATE POLICY "Public read org_reputation_cache" ON org_reputation_cache
  FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Service role org_reputation_cache" ON org_reputation_cache;
CREATE POLICY "Service role org_reputation_cache" ON org_reputation_cache
  FOR ALL TO service_role USING (true) WITH CHECK (true);

COMMENT ON TABLE org_reputation_cache IS 'Cached operational reputation for public access. No PII, org fingerprint only.';
