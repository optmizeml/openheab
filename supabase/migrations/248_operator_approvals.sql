-- ExecutionOS v3.2 — Operator approvals. One inbox. De-duped. No PII beyond subject_fingerprint.

CREATE TABLE IF NOT EXISTS operator_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  intent_id UUID NULL REFERENCES intents(id) ON DELETE SET NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  approval_type TEXT NOT NULL
    CHECK (approval_type IN ('execute_step', 'enable_scope', 'confirm_once', 'destructive_step', 'connect_provider', 'upgrade_required')),
  requested_action_family TEXT NOT NULL,
  requested_action_key TEXT NULL,
  requested_plane TEXT NULL,
  request_idempotency_key TEXT NULL,
  reason_code TEXT NOT NULL,
  reason_statement TEXT NOT NULL CHECK (char_length(reason_statement) <= 140),
  explanation JSONB NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'denied', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_approvals_org_status_created
  ON operator_approvals(organization_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_operator_approvals_org_subject_status
  ON operator_approvals(organization_id, subject_hash, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_operator_approvals_dedupe
  ON operator_approvals(organization_id, subject_hash, approval_type, requested_action_family)
  WHERE status = 'pending';

COMMENT ON TABLE operator_approvals IS 'v3.2: Single approval inbox. De-duped by org+subject+type+action_family when pending.';

ALTER TABLE operator_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_approvals" ON operator_approvals
  FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_operator_approvals" ON operator_approvals
  FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
CREATE POLICY "org_members_insert_operator_approvals" ON operator_approvals
  FOR INSERT TO authenticated
  WITH CHECK (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
CREATE POLICY "org_members_update_operator_approvals" ON operator_approvals
  FOR UPDATE TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
