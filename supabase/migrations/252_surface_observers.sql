-- ExecutionOS v3.5 — Surface observers. Read-only. No PII. Suggest via approvals only.

CREATE TYPE operator_surface_observer_type AS ENUM (
  'stripe_dashboard',
  'support_queue',
  'repo_health',
  'inbox_monitor',
  'browser_pattern',
  'generic_connector'
);

CREATE TABLE IF NOT EXISTS operator_surface_observers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  observer_type operator_surface_observer_type NOT NULL,
  subject_hash TEXT NULL,
  state_snapshot_hash TEXT NOT NULL DEFAULT '',
  anomaly_score NUMERIC NOT NULL DEFAULT 0,
  last_checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_anomaly_at TIMESTAMPTZ NULL,
  suggestion_generated BOOLEAN NOT NULL DEFAULT false,
  last_stabilized_feed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, observer_type)
);

CREATE INDEX IF NOT EXISTS idx_surface_observers_org_type
  ON operator_surface_observers(organization_id, observer_type);
CREATE INDEX IF NOT EXISTS idx_surface_observers_org_anomaly
  ON operator_surface_observers(organization_id, anomaly_score DESC);

COMMENT ON TABLE operator_surface_observers IS 'v3.5: Read-only surface observers. Never execute. Suggest via Approval Inbox only.';

-- Goal created via observer suggestion (for "Observed automatically" badge)
ALTER TABLE operator_goals ADD COLUMN IF NOT EXISTS created_via_observer BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN operator_goals.created_via_observer IS 'v3.5: Set when goal was created from observer suggest_goal approval.';

ALTER TABLE operator_surface_observers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_surface_observers" ON operator_surface_observers FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_surface_observers" ON operator_surface_observers FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

-- Allow suggest_goal approval type for observer-driven suggestions
ALTER TABLE operator_approvals DROP CONSTRAINT IF EXISTS operator_approvals_approval_type_check;
ALTER TABLE operator_approvals ADD CONSTRAINT operator_approvals_approval_type_check
  CHECK (approval_type IN (
    'execute_step', 'enable_scope', 'confirm_once', 'destructive_step',
    'connect_provider', 'upgrade_required', 'suggest_goal'
  ));
