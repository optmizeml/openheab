-- Normalize DeviceSession.health to spec: ok | expired | needs_user | captcha
UPDATE "DeviceSession" SET "health" = 'needs_user' WHERE "health" IN ('needs_you', 'needs-user');
UPDATE "DeviceSession" SET "health" = 'needs_user' WHERE "health" NOT IN ('ok', 'expired', 'needs_user', 'captcha');
