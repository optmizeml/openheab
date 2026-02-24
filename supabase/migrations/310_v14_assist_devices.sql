-- V14 — Assist Mode: devices (desktop companion pairing)
-- service_role full access; org members read limited status (no tokens).

CREATE TABLE IF NOT EXISTS assist_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id TEXT NOT NULL UNIQUE,
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NULL,
  platform TEXT NOT NULL DEFAULT 'unknown',
  last_seen_at TIMESTAMPTZ NULL,
  is_disabled BOOLEAN NOT NULL DEFAULT false,
  allow_actions BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_assist_devices_org_id ON assist_devices(org_id);
CREATE INDEX IF NOT EXISTS idx_assist_devices_device_id ON assist_devices(device_id);
CREATE INDEX IF NOT EXISTS idx_assist_devices_last_seen ON assist_devices(last_seen_at);

ALTER TABLE assist_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_assist_devices_all" ON assist_devices
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Org members can read their org's devices (limited columns only: no tokens)
CREATE POLICY "org_members_assist_devices_read" ON assist_devices
  FOR SELECT TO authenticated
  USING (
    org_id IN (
      SELECT organization_id FROM organization_members WHERE user_id = auth.uid()
    )
  );

COMMENT ON TABLE assist_devices IS 'V14: Assist Mode paired devices. No token storage; device auth via existing device token.';
