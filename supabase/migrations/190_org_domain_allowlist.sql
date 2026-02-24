-- Org domain allowlist (OIDC SSO)

CREATE TABLE IF NOT EXISTS org_domain_allowlist (
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, domain)
);

CREATE INDEX IF NOT EXISTS idx_org_domain_allowlist_domain
ON org_domain_allowlist(domain);

COMMENT ON TABLE org_domain_allowlist IS 'Domain allowlist for OIDC SSO auto-join';
COMMENT ON COLUMN org_domain_allowlist.domain IS 'Email domain (e.g., example.com)';

ALTER TABLE org_domain_allowlist ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_domain_allowlist" ON org_domain_allowlist;
CREATE POLICY "Service role org_domain_allowlist" ON org_domain_allowlist
  FOR ALL TO service_role USING (true) WITH CHECK (true);
