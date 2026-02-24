-- Add device_type to sidecar_device_registrations for mobile/web distinction

ALTER TABLE sidecar_device_registrations
ADD COLUMN IF NOT EXISTS device_type TEXT NOT NULL DEFAULT 'chrome_extension'
CHECK (device_type IN ('chrome_extension', 'edge_extension', 'firefox_extension', 'mobile_web', 'desktop_runtime'));

CREATE INDEX IF NOT EXISTS idx_sidecar_device_registrations_device_type
ON sidecar_device_registrations(organization_id, device_type);

COMMENT ON COLUMN sidecar_device_registrations.device_type IS 'Device type: chrome_extension, edge_extension, firefox_extension, mobile_web, desktop_runtime';
