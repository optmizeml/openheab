-- Protocol Distribution Layer — Reference distribution settings and observations

-- Add reference mode to org_connections
ALTER TABLE org_connections ADD COLUMN IF NOT EXISTS execution_reference_mode TEXT NULL CHECK (execution_reference_mode IN ('off', 'compact', 'full'));
COMMENT ON COLUMN org_connections.execution_reference_mode IS 'Reference distribution mode: off (disabled), compact (minimal), full (human-readable block). Default: compact.';

-- Reference observations (passive cross-org propagation)
CREATE TABLE IF NOT EXISTS reference_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  observer_org_id UUID NOT NULL,
  source_org_id UUID NOT NULL,
  execution_event_id TEXT NOT NULL,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  channel_type TEXT NOT NULL CHECK (channel_type IN ('web', 'email', 'ticket', 'document')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reference_observations_observer
  ON reference_observations(observer_org_id, last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_reference_observations_source
  ON reference_observations(source_org_id, execution_event_id);

CREATE INDEX IF NOT EXISTS idx_reference_observations_event
  ON reference_observations(execution_event_id);

ALTER TABLE reference_observations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role reference_observations" ON reference_observations;
CREATE POLICY "Service role reference_observations" ON reference_observations
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read reference_observations" ON reference_observations;
CREATE POLICY "Org members read reference_observations" ON reference_observations
  FOR SELECT TO authenticated
  USING (
    observer_org_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

COMMENT ON TABLE reference_observations IS 'Passive tracking of reference observations for reputation & network strength. No PII, no tracking.';

-- Org-level reference distribution settings
CREATE TABLE IF NOT EXISTS org_reference_settings (
  organization_id UUID PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  attach_references BOOLEAN NOT NULL DEFAULT true,
  allow_compact BOOLEAN NOT NULL DEFAULT true,
  allow_full BOOLEAN NOT NULL DEFAULT false,
  allow_pre_final BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE org_reference_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role org_reference_settings" ON org_reference_settings;
CREATE POLICY "Service role org_reference_settings" ON org_reference_settings
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members manage org_reference_settings" ON org_reference_settings;
CREATE POLICY "Org members manage org_reference_settings" ON org_reference_settings
  FOR ALL TO authenticated
  USING (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  )
  WITH CHECK (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

COMMENT ON TABLE org_reference_settings IS 'Organization-level reference distribution controls.';
