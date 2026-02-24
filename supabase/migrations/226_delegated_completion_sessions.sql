-- Multi-Step Delegated Completion Engine (MDCE)
-- One active session per subject; event-driven continuation.

CREATE TABLE IF NOT EXISTS delegated_completion_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  intent_id UUID NULL REFERENCES operational_intents(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'completed', 'blocked', 'expired')),
  attention_level_snapshot TEXT NOT NULL DEFAULT 'observe'
    CHECK (attention_level_snapshot IN ('observe', 'assist', 'rely', 'delegate')),
  last_progress_at TIMESTAMPTZ NULL,
  next_check_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completion_goal_state TEXT NOT NULL DEFAULT 'completed',
  max_lifetime_hours INTEGER NOT NULL DEFAULT 72,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_type, subject_fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_delegated_sessions_org_status ON delegated_completion_sessions(organization_id, status) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_delegated_sessions_next_check ON delegated_completion_sessions(next_check_at) WHERE status = 'active';

COMMENT ON TABLE delegated_completion_sessions IS 'MDCE: one active session per subject; continuation runs when next_check_at due and gates allow.';

ALTER TABLE delegated_completion_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_delegated_sessions" ON delegated_completion_sessions FOR ALL TO service_role USING (true) WITH CHECK (true);
