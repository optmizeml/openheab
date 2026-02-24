# Release Candidate Checklist — v1.9

## Pre-Release Steps

### 1. Database Migrations
```bash
# Run all pending migrations
npm run db:migrate

# Verify migrations applied
# Check supabase/migrations/ for:
# - 196_execution_idempotency_keys.sql
# - 197_provider_circuit_breakers.sql
```

### 2. Protocol Lint (STRICT)
```bash
# Must be GREEN
npm run protocol:lint

# Expected output:
# ✅ All EXTERNAL_PROTOCOL routes comply
```

### 3. Test Suite
```bash
# Run RC test suite
npm test tests/release/rc-v1.9/

# Run full release test suite
npm run test:release

# Expected: All tests passing
```

### 4. Smoke Checks
```bash
# Run RC smoke checks
npm run smoke:rc

# Expected: All checks passing
```

### 5. Type Check
```bash
npm run typecheck
```

## Store Packaging Steps

### 1. Build
```bash
npm run build
```

### 2. Verify Build Output
- Check `.next` directory exists
- Verify no build errors
- Check for missing environment variables

### 3. Environment Variables
Ensure all required env vars are set:
- `CRON_SECRET`
- `EXECUTIONOS_DELIVERY_SECRET` (for proof-publications)
- Database connection strings
- Guardian mode settings

## Rollback Steps

### 1. Kill Switch (Immediate)
```sql
-- Global kill switch
UPDATE org_execution_overrides SET execution_disabled = true WHERE organization_id IS NULL;

-- Or per-org
UPDATE org_execution_overrides SET execution_disabled = true WHERE organization_id = '<org-id>';
```

### 2. Circuit Breaker (Per-Provider)
```sql
-- Force close all circuit breakers
UPDATE provider_circuit_breakers SET state = 'closed', failure_count_5m = 0;

-- Or per-provider
UPDATE provider_circuit_breakers 
SET state = 'closed', failure_count_5m = 0 
WHERE provider = 'slack';
```

### 3. Disable Scopes
```sql
-- Disable all device scopes
UPDATE execution_scopes_devices SET enabled = false WHERE organization_id = '<org-id>';

-- Disable connection scopes
UPDATE execution_scopes_connections SET enabled = false WHERE connection_id = '<conn-id>';
```

### 4. Guardian Mode
```bash
# Set guardian to halted (requires system-level config)
# Check lib/guardian/mode.ts for current mode
```

## SLO Targets

### Idempotency
- **Target**: 0 duplicate executions
- **Measurement**: Check `execution_idempotency_keys` for duplicate claims
- **Alert**: If duplicate claims detected, investigate immediately

### Contract Gates
- **Target**: 100% compliance (never execute on assumed/must_rely/irreversible)
- **Measurement**: Monitor `execution_feed_events` with `status='skipped_by_contract'`
- **Alert**: If execution occurs when contract gates should block, investigate immediately

### Connector Success Rate
- **Target**: 99% for non-auth failures
- **Measurement**: `execution_connector_ok_7d` / (`execution_connector_ok_7d` + `execution_connector_failed_7d`)
- **Alert**: If success rate drops below 95%, investigate provider issues

### Mean Time to Recovery (MTTR)
- **Target**: < 5 minutes via guided recovery
- **Measurement**: Time from diagnosis endpoint call to fix applied
- **Alert**: If MTTR exceeds 10 minutes, improve diagnosis UX

### Circuit Breaker Effectiveness
- **Target**: Prevents cascading failures
- **Measurement**: Monitor `provider_circuit_breakers` state transitions
- **Alert**: If circuit opens frequently (> 3 times per hour per provider), investigate provider stability

## Post-Release Monitoring

### 1. Execution Feed
- Monitor for `skipped_by_contract` events
- Verify no executions on assumed/must_rely/irreversible subjects

### 2. Circuit Breakers
- Monitor `provider_circuit_breakers` for open states
- Verify auto-recovery after cooldown

### 3. Idempotency Keys
- Monitor `execution_idempotency_keys` for duplicate claims
- Alert on any duplicates

### 4. Diagnosis Endpoint
- Monitor usage: `GET /api/org/[id]/execution/diagnose`
- Track common blocking reasons
- Improve fix steps based on user feedback

### 5. Runtime Heartbeat
- Monitor `sidecar_device_registrations.last_seen_at` for runtime devices
- Alert if heartbeat age > 10 minutes

## Verification Commands

```bash
# 1. Protocol lint
npm run protocol:lint

# 2. Tests
npm test tests/release/rc-v1.9/

# 3. Smoke checks
npm run smoke:rc

# 4. Type check
npm run typecheck

# 5. Build
npm run build
```

## Critical Path Verification

1. ✅ Idempotency claiming prevents duplicates across planes
2. ✅ Contract gates block execution everywhere
3. ✅ Circuit breakers prevent cascading failures
4. ✅ Diagnosis endpoint returns prioritized reasons
5. ✅ Runtime heartbeat updates device health
6. ✅ No secrets in logs/UI/telemetry
7. ✅ STRICT protocol lint green

## Release Sign-Off

- [ ] All migrations applied
- [ ] Protocol lint STRICT green
- [ ] All RC tests passing
- [ ] Smoke checks passing
- [ ] Type check passing
- [ ] Build successful
- [ ] Rollback plan documented
- [ ] SLO targets defined
- [ ] Monitoring in place
