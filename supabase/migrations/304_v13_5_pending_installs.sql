-- V13.5 — Pending template installs (resume after connect). Expired rows can be cleaned later; no cron required now.

CREATE TABLE IF NOT EXISTS pending_template_installs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  template_code TEXT NOT NULL REFERENCES routine_templates(template_code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 minutes')
);

CREATE INDEX IF NOT EXISTS idx_pending_template_installs_org_created ON pending_template_installs(organization_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pending_template_installs_expires ON pending_template_installs(expires_at);

COMMENT ON TABLE pending_template_installs IS 'V13.5: Pending install after connect. No PII.';

ALTER TABLE pending_template_installs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_pending_template_installs" ON pending_template_installs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_pending_installs" ON pending_template_installs FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
CREATE POLICY "org_members_delete_pending_installs" ON pending_template_installs FOR DELETE TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
