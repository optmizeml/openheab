-- ExecutionOS v3.1 — Skill suggestions. Pending candidates from pattern observer. No PII.

CREATE TABLE IF NOT EXISTS skill_suggestions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  subject_hash TEXT NOT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  action_family TEXT NOT NULL,
  samples INT NOT NULL DEFAULT 0,
  conflicts INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(organization_id, subject_hash, action_family)
);

CREATE INDEX IF NOT EXISTS idx_skill_suggestions_org_status
  ON skill_suggestions(organization_id, status) WHERE status = 'pending';

COMMENT ON TABLE skill_suggestions IS 'v3.1: Candidate skills from pattern observer. Approved ones become operator_skills.';

ALTER TABLE skill_suggestions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_skill_suggestions" ON skill_suggestions FOR ALL TO service_role USING (true) WITH CHECK (true);
