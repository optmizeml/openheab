# Production Deployment Guide

## Environment Variables

### Required

- `DATABASE_URL`: Supabase connection string
- `SUPABASE_SERVICE_ROLE_KEY`: Service role key for admin operations
- `NEXT_PUBLIC_BASE_URL`: Public base URL (e.g., `https://executionos.com`)
- `CRON_SECRET`: Secret for cron endpoint authentication

### Optional

- `MIN_EXT_VERSION`: Minimum extension version (default: `1.0.0`)
- `EXECUTION_DISABLE_ALL`: Global kill switch (`1` to disable all execution)
- `INTERNAL_TELEMETRY_SECRET`: Secret for telemetry endpoint (defaults to `CRON_SECRET`)
- `READY_SECRET`: Secret for readiness endpoint (defaults to `CRON_SECRET`)
- `INVITE_SECRET`: Secret for invite token signing (defaults to `ONBOARD_PAIRING_SECRET`)

## Cron Schedules

Recommended cron schedules (via Vercel cron or external scheduler):

- `/api/cron/connector-execution`: Every 2 minutes
- `/api/cron/autopilot`: Every 5 minutes
- `/api/cron/pairing-gc`: Every hour
- `/api/cron/attention-engine`: Every 10 minutes

## Incident Switches

### Global Kill Switch

Set `EXECUTION_DISABLE_ALL=1` to disable all execution globally.

### Per-Org Kill Switch

```sql
INSERT INTO org_execution_overrides (organization_id, execution_disabled, reason_code, updated_at)
VALUES ('org-id', true, 'INCIDENT', NOW());
```

To re-enable:

```sql
UPDATE org_execution_overrides
SET execution_disabled = false, updated_at = NOW()
WHERE organization_id = 'org-id';
```

## Min Extension Version Strategy

1. Update `packages/sidecar-extension/src/version.js` with new version
2. Set `MIN_EXT_VERSION` env var to require minimum version
3. Extension panel shows "Update required" banner
4. Users update via store

**CI Check:** If server `MIN_EXT_VERSION` > extension `EXT_VERSION`, CI should fail.

## Rollback Strategy

1. **Code rollback:** Revert deployment via Vercel/CI
2. **Database rollback:** Run migrations in reverse (if needed)
3. **Kill switch:** Enable global kill switch if needed
4. **Version rollback:** Lower `MIN_EXT_VERSION` if extension compatibility broken

## Health Endpoints

- `/api/health` (public): Returns `ok: true` + version
- `/api/ready` (internal): Checks DB connectivity + critical tables

Monitor `/api/ready` for deployment health.

## Key Rotation

### Device Token Secret

1. Generate new secret: `openssl rand -hex 32`
2. Update `DEVICE_TOKEN_SECRET` env var
3. Existing tokens remain valid until rotation
4. New tokens use new secret

### Receipt Signing Secret

1. Generate new secret: `openssl rand -hex 32`
2. Update `RECEIPT_SIGNING_SECRET` env var
3. Old receipts remain verifiable (if old secret stored)
4. New receipts use new secret

### OAuth Secrets

Rotate per provider:
- Update provider app credentials
- Update `OAUTH_[PROVIDER]_CLIENT_ID` and `OAUTH_[PROVIDER]_CLIENT_SECRET`
- Existing connections remain valid until refresh

## Monitoring

- Telemetry: `/internal/telemetry` (admin only)
- Device health: `/api/org/[id]/execution/devices`
- Execution health: `/org/[id]/integrations/execution/health`

## Backup

- Database: Supabase automatic backups (daily)
- Critical tables: `organizations`, `sidecar_device_registrations`, `execution_feed_events`
