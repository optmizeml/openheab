-- V13.7 — Pending pack installs (resume after connect).

CREATE TABLE IF NOT EXISTS pending_pack_installs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  pack_code TEXT NOT NULL REFERENCES pack_definitions(pack_code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes')
);

CREATE INDEX IF NOT EXISTS idx_pending_pack_installs_org_created ON pending_pack_installs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pending_pack_installs_expires ON pending_pack_installs(expires_at);

COMMENT ON TABLE pending_pack_installs IS 'V13.7: Pending pack install after connect. No PII.';

ALTER TABLE pending_pack_installs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pending_pack_installs" ON pending_pack_installs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_pending_pack_installs" ON pending_pack_installs FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
CREATE POLICY "org_members_delete_pending_pack_installs" ON pending_pack_installs FOR DELETE TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
