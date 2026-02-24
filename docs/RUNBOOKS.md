# Production Runbooks

## Overview

Runbooks provide exact steps for common production incidents. All commands are deterministic and reversible.

## Pairing Outage

### Symptoms
- Pairing sessions failing with 429 rate limit
- Users unable to pair devices
- `pairing_sessions` table shows many `rate_limited` status

### Diagnosis
```sql
-- Check pairing rate limit status
SELECT status, COUNT(*) 
FROM pairing_sessions 
WHERE created_at > NOW() - INTERVAL '1 hour'
GROUP BY status;
```

### Resolution

**Option 1: Increase rate limit (if infrastructure allows)**
```sql
-- Check current rate limit config (if stored in DB)
-- Adjust via application config if needed
```

**Option 2: Clear expired sessions**
```sql
-- Clean up expired sessions to free capacity
DELETE FROM pairing_sessions 
WHERE status = 'expired' 
AND expires_at < NOW() - INTERVAL '1 day';
```

**Option 3: Temporary disable pairing (last resort)**
```sql
-- Set global kill switch (blocks all execution, including pairing)
-- See "Kill Switch" section below
```

### Rollback
- Re-enable pairing by removing kill switch
- Monitor pairing success rate

## Connector Provider Outage

### Symptoms
- Circuit breaker open for provider
- Execution blocked with "provider temporarily unavailable"
- High failure count in `provider_circuit_breakers`

### Diagnosis
```sql
-- Check circuit breaker state
SELECT organization_id, provider, state, failure_count_5m, opened_at
FROM provider_circuit_breakers
WHERE state = 'open';
```

### Resolution

**Option 1: Wait for auto-recovery**
- Circuit breaker auto-transitions to `half_open` after 10-minute cooldown
- Monitor: `SELECT * FROM provider_circuit_breakers WHERE state = 'half_open'`

**Option 2: Force close circuit breaker**
```sql
-- Force close (use with caution)
UPDATE provider_circuit_breakers
SET state = 'closed',
    failure_count_5m = 0,
    opened_at = NULL,
    next_retry_at = NULL
WHERE organization_id = '<org-id>' 
AND provider = '<provider>';
```

**Option 3: Verify provider API status**
- Check provider status page
- Verify API keys are valid
- Check connection status: `SELECT * FROM org_connections WHERE provider = '<provider>'`

### Rollback
- Circuit breaker will auto-recover on success
- Or manually close if provider is confirmed healthy

## Token Rotation/Revoke Incidents

### Symptoms
- Devices showing "revoked" status
- Users unable to authenticate
- `sidecar_device_registrations.revoked_at` is set

### Diagnosis
```sql
-- Check revoked devices
SELECT device_id, revoked_at, last_seen_at
FROM sidecar_device_registrations
WHERE revoked_at IS NOT NULL
AND revoked_at > NOW() - INTERVAL '1 day';
```

### Resolution

**Option 1: Re-pair device**
- User must re-pair via extension
- New device token will be issued

**Option 2: Un-revoke device (admin only)**
```sql
-- Un-revoke device (use with caution)
UPDATE sidecar_device_registrations
SET revoked_at = NULL
WHERE device_id = '<device-id>';
```

**Option 3: Rotate device token**
- User must refresh token via `/api/sidecar/refresh` endpoint
- Or re-pair device

### Rollback
- Re-pair device
- Or un-revoke if revocation was accidental

## Autopilot Misbehavior

### Symptoms
- Autopilot executing unexpectedly
- Autopilot executing on wrong subjects
- High autopilot activity

### Diagnosis
```sql
-- Check autopilot activity
SELECT org_id, enabled, max_actions_per_hour, updated_at
FROM autopilot_policies
WHERE enabled = true;

-- Check recent autopilot executions
SELECT organization_id, subject_type, subject_fingerprint, created_at
FROM execution_feed_events
WHERE source_type = 'autopilot'
AND created_at > NOW() - INTERVAL '1 hour';
```

### Resolution

**Option 1: Disable autopilot for org**
```sql
UPDATE autopilot_policies
SET enabled = false,
    updated_at = NOW()
WHERE org_id = '<org-id>';
```

**Option 2: Narrow scopes**
```sql
-- Disable destructive scopes
UPDATE execution_scopes_devices
SET enabled = false
WHERE organization_id = '<org-id>'
AND allowed_action_key IN ('payment', 'delete', 'irreversible_action');

UPDATE execution_scopes_connections
SET enabled = false
WHERE connection_id IN (
  SELECT id FROM org_connections WHERE organization_id = '<org-id>'
)
AND allowed_action_key IN ('payment', 'delete', 'irreversible_action');
```

**Option 3: Reduce autopilot rate limit**
```sql
UPDATE autopilot_policies
SET max_actions_per_hour = 1,
    updated_at = NOW()
WHERE org_id = '<org-id>';
```

### Rollback
```sql
-- Re-enable autopilot
UPDATE autopilot_policies
SET enabled = true,
    updated_at = NOW()
WHERE org_id = '<org-id>';

-- Re-enable scopes
UPDATE execution_scopes_devices
SET enabled = true
WHERE organization_id = '<org-id>';

UPDATE execution_scopes_connections
SET enabled = true
WHERE connection_id IN (
  SELECT id FROM org_connections WHERE organization_id = '<org-id>'
);
```

## Unexpected Execution Blocks

### Symptoms
- Execution blocked unexpectedly
- Users reporting "why didn't it execute?"
- High `execution_blocked_missing_scope_7d` metric

### Diagnosis

**Use diagnosis endpoint:**
```bash
curl -H "Authorization: Bearer <secret>" \
  "https://app.executeos.com/api/org/<org-id>/execution/diagnose?subject_type=<type>&subject_fingerprint=<fp>"
```

**Or check manually:**
```sql
-- Check recent blocked executions
SELECT status, human_summary, created_at
FROM execution_feed_events
WHERE status = 'blocked'
AND created_at > NOW() - INTERVAL '1 hour';

-- Check missing scopes
SELECT organization_id, COUNT(*) as blocked_count
FROM execution_feed_events
WHERE human_summary LIKE '%missing scope%'
AND created_at > NOW() - INTERVAL '7 days'
GROUP BY organization_id;
```

### Resolution

**Guided recovery via diagnosis endpoint:**
1. Call `/api/org/[id]/execution/diagnose` with subject details
2. Review prioritized blocking reasons
3. Follow fix steps provided in response

**Manual fix:**
- Enable missing scopes (see "Narrow scopes" section above, but enable instead)
- Connect provider if missing
- Re-pair device if revoked
- Disable kill switch if active

### Rollback
- Re-disable scopes if needed
- Re-enable kill switch if needed

## Budget Exceed Ramp

### Symptoms
- Execution blocked by budget
- High `budget_exceeded` feed events
- Users hitting rate limits

### Diagnosis
```sql
-- Check budget blocks
SELECT organization_id, COUNT(*) as budget_blocks
FROM execution_feed_events
WHERE human_summary LIKE '%rate limit%'
AND created_at > NOW() - INTERVAL '1 hour'
GROUP BY organization_id;
```

### Resolution

**Option 1: Increase budget (if plan allows)**
- Update plan limits via billing system
- Or temporarily increase via `org_execution_overrides`

**Option 2: Wait for budget window reset**
- Budgets reset hourly/daily
- Monitor: `SELECT * FROM execution_budgets WHERE organization_id = '<org-id>'`

**Option 3: Disable budget temporarily (admin only)**
```sql
-- Note: Budgets are enforced in code, not DB
-- Adjust budget limits in application config if needed
```

### Rollback
- Revert budget limits
- Or wait for natural reset

## Kill Switch

### Global Kill Switch

**Enable:**
```bash
# Set environment variable
export EXECUTION_DISABLE_ALL=1

# Or in production config
EXECUTION_DISABLE_ALL=1
```

**Disable:**
```bash
# Unset environment variable
unset EXECUTION_DISABLE_ALL

# Or remove from production config
```

### Per-Org Kill Switch

**Enable:**
```sql
INSERT INTO org_execution_overrides (organization_id, execution_disabled, reason_code, updated_at)
VALUES ('<org-id>', true, 'INCIDENT', NOW())
ON CONFLICT (organization_id) 
DO UPDATE SET 
  execution_disabled = true,
  reason_code = 'INCIDENT',
  updated_at = NOW();
```

**Disable:**
```sql
UPDATE org_execution_overrides
SET execution_disabled = false,
    reason_code = NULL,
    updated_at = NOW()
WHERE organization_id = '<org-id>';
```

### Verify Kill Switch Status
```sql
-- Check org kill switches
SELECT organization_id, execution_disabled, reason_code
FROM org_execution_overrides
WHERE execution_disabled = true;

-- Check global (via env var or guardian mode)
-- See guardian mode check in code
```

## Scoped Disable

### Disable Destructive Scopes
```sql
-- Disable destructive scopes for org
UPDATE execution_scopes_devices
SET enabled = false
WHERE organization_id = '<org-id>'
AND allowed_action_key IN ('payment', 'delete', 'irreversible_action');

UPDATE execution_scopes_connections
SET enabled = false
WHERE connection_id IN (
  SELECT id FROM org_connections WHERE organization_id = '<org-id>'
)
AND allowed_action_key IN ('payment', 'delete', 'irreversible_action');
```

### Re-enable Scopes
```sql
-- Re-enable scopes
UPDATE execution_scopes_devices
SET enabled = true
WHERE organization_id = '<org-id>';

UPDATE execution_scopes_connections
SET enabled = true
WHERE connection_id IN (
  SELECT id FROM org_connections WHERE organization_id = '<org-id>'
);
```

## Emergency Rollback Checklist

1. **Set global kill switch** (if needed)
   ```bash
   EXECUTION_DISABLE_ALL=1
   ```

2. **Set org kill switches** (if needed)
   ```sql
   UPDATE org_execution_overrides SET execution_disabled = true WHERE organization_id IN (...);
   ```

3. **Disable autopilot** (if needed)
   ```sql
   UPDATE autopilot_policies SET enabled = false;
   ```

4. **Disable destructive scopes** (if needed)
   ```sql
   UPDATE execution_scopes_devices SET enabled = false WHERE allowed_action_key IN ('payment', 'delete');
   UPDATE execution_scopes_connections SET enabled = false WHERE allowed_action_key IN ('payment', 'delete');
   ```

5. **Verify execution is blocked**
   ```bash
   curl -H "Authorization: Bearer <secret>" \
     "https://app.executeos.com/api/org/<org-id>/execution/diagnose?subject_type=test&subject_fingerprint=test"
   ```

## Recovery Checklist

1. **Remove kill switches**
   ```bash
   unset EXECUTION_DISABLE_ALL
   ```
   ```sql
   UPDATE org_execution_overrides SET execution_disabled = false;
   ```

2. **Re-enable autopilot** (if disabled)
   ```sql
   UPDATE autopilot_policies SET enabled = true WHERE org_id IN (...);
   ```

3. **Re-enable scopes** (if disabled)
   ```sql
   UPDATE execution_scopes_devices SET enabled = true;
   UPDATE execution_scopes_connections SET enabled = true;
   ```

4. **Verify execution resumes**
   - Check execution feed for new events
   - Monitor circuit breakers
   - Check diagnosis endpoint
