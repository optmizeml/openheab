-- V13.4 — Time-based autopilot routines. Solo-first. No PII. Append-only runs.

CREATE TABLE IF NOT EXISTS operator_routines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  routine_type TEXT NOT NULL
    CHECK (routine_type IN ('inbox_clean', 'billing_alignment', 'ticket_closure', 'dev_check', 'custom')),
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  schedule TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  approval_mode TEXT NOT NULL DEFAULT 'confirm_once'
    CHECK (approval_mode IN ('auto', 'confirm_once', 'always_confirm')),
  active BOOLEAN NOT NULL DEFAULT false,
  last_run_at TIMESTAMPTZ,
  next_run_at TIMESTAMPTZ,
  last_outcome TEXT
    CHECK (last_outcome IS NULL OR last_outcome IN ('no_action', 'created_approval', 'executed', 'blocked', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_routines_org_active ON operator_routines(organization_id, active);
CREATE INDEX IF NOT EXISTS idx_operator_routines_org_next ON operator_routines(organization_id, next_run_at);
CREATE INDEX IF NOT EXISTS idx_operator_routines_subject ON operator_routines(subject_hash);

COMMENT ON TABLE operator_routines IS 'V13.4: Recurring routines. Schedule normalized. No PII.';

ALTER TABLE operator_routines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_routines" ON operator_routines FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_operator_routines" ON operator_routines FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS routine_runs (
  id BIGSERIAL PRIMARY KEY,
  routine_id UUID NOT NULL REFERENCES operator_routines(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decision TEXT NOT NULL
    CHECK (decision IN ('no_action', 'created_approval', 'executed', 'blocked', 'failed')),
  reason_code TEXT,
  created_approval_id UUID,
  execution_event_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_routine_runs_routine ON routine_runs(routine_id);
CREATE INDEX IF NOT EXISTS idx_routine_runs_org_ran ON routine_runs(organization_id, ran_at DESC);

COMMENT ON TABLE routine_runs IS 'V13.4: Append-only routine run log. No PII. No raw text.';

ALTER TABLE routine_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_routine_runs" ON routine_runs FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_select_routine_runs" ON routine_runs FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));
