-- ExecutionOS v3.3 — Life areas. Work | Personal | Finance | Support. No org in user mental model.

CREATE TYPE life_area_type AS ENUM ('work', 'personal', 'finance', 'support', 'custom');

CREATE TABLE IF NOT EXISTS life_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  area_type life_area_type NOT NULL DEFAULT 'work',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_life_areas_org ON life_areas(organization_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_life_areas_org_type ON life_areas(organization_id, area_type);

CREATE TABLE IF NOT EXISTS intent_life_area (
  intent_id UUID NOT NULL REFERENCES intents(id) ON DELETE CASCADE,
  life_area_id UUID NOT NULL REFERENCES life_areas(id) ON DELETE CASCADE,
  PRIMARY KEY (intent_id)
);

CREATE INDEX IF NOT EXISTS idx_intent_life_area_life_area ON intent_life_area(life_area_id);

COMMENT ON TABLE life_areas IS 'v3.3: Work, Personal, Finance, Support. One row per (org, area_type).';
COMMENT ON TABLE intent_life_area IS 'v3.3: Intent belongs to one life area.';

ALTER TABLE life_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_life_areas" ON life_areas FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_life_areas" ON life_areas FOR SELECT TO authenticated
  USING (organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid()));

ALTER TABLE intent_life_area ENABLE ROW LEVEL SECURITY;
CREATE POLICY "service_role_intent_life_area" ON intent_life_area FOR ALL TO service_role USING (true) WITH CHECK (true);
CREATE POLICY "org_members_intent_life_area" ON intent_life_area FOR SELECT TO authenticated
  USING (life_area_id IN (SELECT id FROM life_areas WHERE organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())));

-- Create 4 standard areas when org is created
CREATE OR REPLACE FUNCTION create_default_life_areas_for_org()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO life_areas (organization_id, name, area_type)
  VALUES
    (NEW.id, 'Work', 'work'),
    (NEW.id, 'Personal', 'personal'),
    (NEW.id, 'Finance', 'finance'),
    (NEW.id, 'Support', 'support')
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trigger_create_default_life_areas ON organizations;
CREATE TRIGGER trigger_create_default_life_areas
  AFTER INSERT ON organizations
  FOR EACH ROW EXECUTE FUNCTION create_default_life_areas_for_org();

-- Backfill: create default life_areas for existing orgs that have none
INSERT INTO life_areas (organization_id, name, area_type)
SELECT o.id, v.name, v.area_type::life_area_type
FROM organizations o
CROSS JOIN (VALUES
  ('Work', 'work'),
  ('Personal', 'personal'),
  ('Finance', 'finance'),
  ('Support', 'support')
) AS v(name, area_type)
WHERE NOT EXISTS (SELECT 1 FROM life_areas la WHERE la.organization_id = o.id)
ON CONFLICT (organization_id, area_type) DO NOTHING;
