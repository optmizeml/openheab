-- Org user sync (SCIM-lite: hashed identities)

CREATE TABLE IF NOT EXISTS org_user_sync (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operator' CHECK (role IN ('admin', 'operator', 'viewer')),
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, email_hash)
);

CREATE INDEX IF NOT EXISTS idx_org_user_sync_org
ON org_user_sync(organization_id, synced_at DESC);

COMMENT ON TABLE org_user_sync IS 'SCIM-lite user sync: hashed email identities';
COMMENT ON COLUMN org_user_sync.email_hash IS 'SHA-256 hash of email (salted with org secret)';

ALTER TABLE org_user_sync ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_user_sync" ON org_user_sync;
CREATE POLICY "Service role org_user_sync" ON org_user_sync
  FOR ALL TO service_role USING (true) WITH CHECK (true);
