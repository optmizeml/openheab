-- ExecutionOS V4 — Cross-org responsibility links. No other org identity exposed.

CREATE TABLE IF NOT EXISTS cross_org_responsibility_links (
  subject_hash TEXT NOT NULL,
  org_id_hash TEXT NOT NULL,
  contract_level TEXT NOT NULL DEFAULT 'reconcile',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (subject_hash, org_id_hash)
);

CREATE INDEX IF NOT EXISTS idx_cross_org_links_subject ON cross_org_responsibility_links(subject_hash);

COMMENT ON TABLE cross_org_responsibility_links IS 'V4: When clearing reference accessed by new org, suggest reconciliation. Never expose other org identity.';

ALTER TABLE cross_org_responsibility_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_cross_org_links" ON cross_org_responsibility_links FOR ALL TO service_role USING (true) WITH CHECK (true);
