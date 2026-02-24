-- Operator Skill Library — deterministic playbooks learned from successful runs.

CREATE TABLE IF NOT EXISTS operator_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  name TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  subject_type TEXT NOT NULL,
  trigger_state TEXT NOT NULL,
  desired_state TEXT NOT NULL,
  preferred_planes TEXT[] NOT NULL DEFAULT '{}',
  allowed_action_keys TEXT[] NOT NULL DEFAULT '{}',
  selector_hints JSONB NULL,
  connector_bindings JSONB NULL,
  compiled_plan_template JSONB NOT NULL DEFAULT '{}',
  confidence NUMERIC(5,4) NOT NULL DEFAULT 0.5 CHECK (confidence >= 0 AND confidence <= 1),
  samples INT NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_skills_org_subject_trigger
  ON operator_skills(organization_id, subject_type, trigger_state);
CREATE INDEX IF NOT EXISTS idx_operator_skills_org_last_used
  ON operator_skills(organization_id, last_used_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS skill_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NULL,
  skill_id UUID NOT NULL REFERENCES operator_skills(id) ON DELETE CASCADE,
  execution_event_id TEXT NULL,
  intent_id UUID NULL,
  plane TEXT NOT NULL CHECK (plane IN ('connectors', 'sidecar', 'runtime_node', 'none')),
  status TEXT NOT NULL CHECK (status IN (
    'planned', 'enqueued', 'skipped_by_contract', 'blocked_by_scope', 'failed', 'succeeded'
  )),
  reason_code TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skill_runs_skill ON skill_runs(skill_id);
CREATE INDEX IF NOT EXISTS idx_skill_runs_org ON skill_runs(organization_id) WHERE organization_id IS NOT NULL;

ALTER TABLE operator_skills ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role operator_skills" ON operator_skills;
CREATE POLICY "Service role operator_skills" ON operator_skills
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read operator_skills" ON operator_skills;
CREATE POLICY "Org members read operator_skills" ON operator_skills
  FOR SELECT TO authenticated
  USING (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

ALTER TABLE skill_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role skill_runs" ON skill_runs;
CREATE POLICY "Service role skill_runs" ON skill_runs
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read skill_runs" ON skill_runs;
CREATE POLICY "Org members read skill_runs" ON skill_runs
  FOR SELECT TO authenticated
  USING (
    organization_id IS NULL OR organization_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );
