-- SIDECAR — Device token rotation and revoke
ALTER TABLE sidecar_device_registrations
  ADD COLUMN IF NOT EXISTS last_token_issued_at TIMESTAMPTZ NULL;

ALTER TABLE sidecar_device_registrations
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ NULL;

COMMENT ON COLUMN sidecar_device_registrations.last_token_issued_at IS 'When the current device token was issued; tokens with iat < this (minus skew) are rejected.';
COMMENT ON COLUMN sidecar_device_registrations.revoked_at IS 'When the device was revoked; non-null => verifyDeviceToken must reject.';
