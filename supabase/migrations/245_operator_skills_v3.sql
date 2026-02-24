-- ExecutionOS v3 — Operator skills: action_family + safety_requirements for skill compiler.

ALTER TABLE operator_skills
  ADD COLUMN IF NOT EXISTS action_family TEXT NULL;

ALTER TABLE operator_skills
  ADD COLUMN IF NOT EXISTS safety_requirements JSONB NULL DEFAULT '{}';

ALTER TABLE operator_skills
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NULL;

UPDATE operator_skills SET updated_at = created_at WHERE updated_at IS NULL;
ALTER TABLE operator_skills ALTER COLUMN updated_at SET DEFAULT NOW();

COMMENT ON COLUMN operator_skills.action_family IS 'v3: Action family from coordination layer (update_state, repair_state, etc.).';
COMMENT ON COLUMN operator_skills.safety_requirements IS 'v3: { non_destructive_only: boolean, min_reliance: string }.';
