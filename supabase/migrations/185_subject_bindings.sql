-- Default Network Effect Layer — Subject binding registry

CREATE TABLE IF NOT EXISTS subject_bindings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL,
  device_id TEXT NULL,
  connection_id TEXT NULL,
  subject_type TEXT NOT NULL,
  subject_fingerprint TEXT NOT NULL,
  provider_hint TEXT NULL CHECK (provider_hint IN ('slack', 'jira', 'zendesk', 'salesforce', 'okta', 'google', 'stripe', 'microsoft', 'web')),
  tab_context_hash TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (device_id IS NOT NULL AND connection_id IS NULL) OR
    (device_id IS NULL AND connection_id IS NOT NULL) OR
    (device_id IS NULL AND connection_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_subject_bindings_org_subject
  ON subject_bindings(organization_id, subject_type, subject_fingerprint);

CREATE INDEX IF NOT EXISTS idx_subject_bindings_device
  ON subject_bindings(device_id) WHERE device_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subject_bindings_connection
  ON subject_bindings(connection_id) WHERE connection_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subject_bindings_provider
  ON subject_bindings(provider_hint) WHERE provider_hint IS NOT NULL;

ALTER TABLE subject_bindings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role subject_bindings" ON subject_bindings;
CREATE POLICY "Service role subject_bindings" ON subject_bindings
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read subject_bindings" ON subject_bindings;
CREATE POLICY "Org members read subject_bindings" ON subject_bindings
  FOR SELECT TO authenticated
  USING (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );

COMMENT ON TABLE subject_bindings IS 'Registry of subject bindings for autopilot routing. No PII, fingerprint-only.';
