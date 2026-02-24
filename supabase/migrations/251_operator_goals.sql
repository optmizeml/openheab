-- ExecutionOS v3.4 — Goals. Cross-subject orchestration. Goal is parent; intents are children.

CREATE TYPE operator_goal_type AS ENUM (
  'billing_access',
  'support_resolution',
  'deployment_health',
  'lead_response',
  'custom'
);

CREATE TABLE IF NOT EXISTS operator_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  goal_type operator_goal_type NOT NULL DEFAULT 'custom',
  description TEXT NOT NULL,
  life_area_id UUID NOT NULL REFERENCES life_areas(id) ON DELETE CASCADE,
  approval_mode TEXT NOT NULL DEFAULT 'confirm_once'
    CHECK (approval_mode IN ('auto', 'confirm_once', 'always_confirm')),
  active BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_operator_goals_org ON operator_goals(organization_id);
CREATE INDEX IF NOT EXISTS idx_operator_goals_org_active ON operator_goals(organization_id, active) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_operator_goals_life_area ON operator_goals(life_area_id);

CREATE TABLE IF NOT EXISTS goal_bindings (
  goal_id UUID NOT NULL REFERENCES operator_goals(id) ON DELETE CASCADE,
  intent_id UUID NOT NULL REFERENCES intents(id) ON DELETE CASCADE,
  PRIMARY KEY (goal_id, intent_id)
);

CREATE INDEX IF NOT EXISTS idx_goal_bindings_goal ON goal_bindings(goal_id);
CREATE INDEX IF NOT EXISTS idx_goal_bindings_intent ON goal_bindings(intent_id);

COMMENT ON TABLE operator_goals IS 'v3.4: Goal-based orchestration. Parent of intents.';
COMMENT ON TABLE goal_bindings IS 'v3.4: Goal → intent bindings.';

ALTER TABLE operator_goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_operator_goals" ON operator_goals FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_operator_goals" ON operator_goals FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

ALTER TABLE goal_bindings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_goal_bindings" ON goal_bindings FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_goal_bindings" ON goal_bindings FOR SELECT TO authenticated
  USING (goal_id IN (SELECT id FROM operator_goals WHERE organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())));
