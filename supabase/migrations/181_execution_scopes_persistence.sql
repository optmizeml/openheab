-- Execution scopes persistence — direct storage per connection/device (simpler UI).

-- Add quiet_hours to autopilot_policies
ALTER TABLE autopilot_policies ADD COLUMN IF NOT EXISTS quiet_hours JSONB NULL;
COMMENT ON COLUMN autopilot_policies.quiet_hours IS 'Optional quiet hours: {enabled: boolean, start: "HH:MM", end: "HH:MM"} in org timezone.';

-- Direct scopes storage per connection (simpler than bindings)
CREATE TABLE IF NOT EXISTS execution_scopes_connections (
  connection_id TEXT PRIMARY KEY REFERENCES org_connections(id) ON DELETE CASCADE,
  scopes_json JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_execution_scopes_connections_updated
  ON execution_scopes_connections(updated_at DESC);

-- Direct scopes storage per device
CREATE TABLE IF NOT EXISTS execution_scopes_devices (
  device_id TEXT NOT NULL,
  organization_id UUID NOT NULL,
  scopes_json JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (organization_id, device_id)
);

CREATE INDEX IF NOT EXISTS idx_execution_scopes_devices_org
  ON execution_scopes_devices(organization_id, updated_at DESC);

ALTER TABLE execution_scopes_connections ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_scopes_connections" ON execution_scopes_connections;
CREATE POLICY "Service role execution_scopes_connections" ON execution_scopes_connections
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read execution_scopes_connections" ON execution_scopes_connections;
CREATE POLICY "Org members read execution_scopes_connections" ON execution_scopes_connections
  FOR SELECT TO authenticated
  USING (
    connection_id IN (
      SELECT id FROM org_connections WHERE organization_id IN (
        SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
      )
    )
  );

ALTER TABLE execution_scopes_devices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Service role execution_scopes_devices" ON execution_scopes_devices;
CREATE POLICY "Service role execution_scopes_devices" ON execution_scopes_devices
  FOR ALL TO service_role USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Org members read execution_scopes_devices" ON execution_scopes_devices;
CREATE POLICY "Org members read execution_scopes_devices" ON execution_scopes_devices
  FOR SELECT TO authenticated
  USING (
    organization_id IN (SELECT organization_id FROM organization_members WHERE user_id = auth.uid())
  );
