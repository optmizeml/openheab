# RC v1.10 "Launch-Ready" Implementation Summary

## Overview

v1.10 delivers production-ready store submission, observability, runbooks, and zero-support recovery flows.

## Files Changed/Added

### Phase 1: Store Submission Pack
- `scripts/release/store-pack.ts` - Deterministic extension packaging with validation
- `scripts/release/store-verify.ts` - Hash verification for reproducibility
- `tests/release/store-pack.test.ts` - Store pack validation tests
- `package.json` - Added `release:store:pack` and `release:store:verify` scripts

### Phase 2: Production Alerts
- `app/api/internal/telemetry/alerts/route.ts` - Internal alerts endpoint (INTERNAL_CONTROL)
- `app/internal/alerts/page.tsx` - Admin alerts UI page
- `tests/internal/alerts.test.ts` - Alert generation and redaction tests

### Phase 3: Runbooks & Rollback
- `docs/RUNBOOKS.md` - Comprehensive production runbooks
- `scripts/release/rollback.ts` - Rollback instruction generator (read-only)

### Phase 4: Mirror Worker + Runtime Node Hardening
- `docs/DEPLOY_MIRROR_WORKER.md` - Mirror worker deployment guide
- `docs/DEPLOY_RUNTIME_NODE.md` - Runtime node deployment guide
- `packages/mirror-worker/src/types.ts` - Added `lastIngestionTime` and `lastEmitTime` to HealthStatus
- `packages/mirror-worker/src/worker.ts` - Enhanced health to include ingestion/emit times
- `packages/runtime-node/src/queue.ts` - Added `getStats()` method
- `packages/runtime-node/src/executor.ts` - Added metrics tracking (`successes_7d`, `fails_7d`, `last_run_at`, `status`)
- `packages/runtime-node/src/server.ts` - Enhanced `/metrics` endpoint with full metrics
- `tests/mirror-worker/health-ready.test.ts` - Mirror worker health tests
- `tests/runtime-node/metrics-shape.test.ts` - Runtime node metrics tests

### Phase 5: E2E Zero-Support Recovery
- `tests/release/e2e-recovery.test.ts` - End-to-end recovery flow tests

## How to Run

### Store Submission
```bash
# Package extension for store submission
npm run release:store:pack

# Verify package hashes match
npm run release:store:verify
```

### Tests
```bash
# Store pack tests
npm test tests/release/store-pack.test.ts

# Alerts tests
npm test tests/internal/alerts.test.ts

# Mirror worker health tests
npm test tests/mirror-worker/health-ready.test.ts

# Runtime node metrics tests
npm test tests/runtime-node/metrics-shape.test.ts

# E2E recovery tests
npm test tests/release/e2e-recovery.test.ts
```

## Alerts & Thresholds

The alerts endpoint (`/api/internal/telemetry/alerts`) monitors:

1. **Global kill switch** - `EXECUTION_DISABLE_ALL=1`
2. **Guardian mode** - `halted` or `unsafe`
3. **Org kill switches** - Per-org execution disabled
4. **Circuit breakers** - Provider circuit open (state = 'open')
5. **Missing scope spike** - `execution_blocked_missing_scope_7d >= 100`
6. **Budget exceeded spike** - `>= 50` per hour
7. **Pairing 429 spike** - `>= 10` per hour
8. **Sidecar manual login spike** - `>= 20` per hour
9. **Connector fail spike** - `>= 50` per hour (excluding needs_reauth)

Alert severities:
- `critical`: Global kill switch, guardian halted/unsafe
- `warning`: Circuit breaker open, pairing 429, connector fail
- `info`: Budget exceeded, sidecar manual login

## Protocol Lint Status

✅ **STRICT protocol lint is GREEN**

All EXTERNAL_PROTOCOL routes comply. Internal routes are properly classified.

## Behavior Changes

### Minimal Safety-Driven Changes Only

1. **Mirror worker health** - Now includes `lastIngestionTime` and `lastEmitTime` (for observability)
2. **Runtime node metrics** - Enhanced `/metrics` endpoint with `queued_count`, `running_count`, `successes_7d`, `fails_7d`, `last_run_at`, `executor_status`
3. **Alerts endpoint** - New internal endpoint for production monitoring (no user-facing changes)

### No Breaking Changes

- All existing endpoints remain unchanged
- No migrations required (uses existing tables)
- No changes to execution logic or contract gates
- No changes to guardian modes or kill switches

## Verification Checklist

- ✅ Store pack scripts created and tested
- ✅ Alerts endpoint created (INTERNAL_CONTROL)
- ✅ Alerts UI page created
- ✅ Runbooks documentation complete
- ✅ Rollback script created (read-only)
- ✅ Mirror worker health enhanced
- ✅ Runtime node metrics enhanced
- ✅ Deployment docs created
- ✅ E2E recovery tests created
- ✅ STRICT protocol lint green
- ✅ No secrets/PII in alerts
- ✅ No marketing copy added
- ✅ No new PUBLIC classification
- ✅ Contract gates remain absolute

## Next Steps

1. **Store Submission**: Run `npm run release:store:pack` and submit zips to Chrome/Edge/Firefox stores
2. **Production Monitoring**: Set up alerts dashboard at `/internal/alerts`
3. **Deployment**: Follow `DEPLOY_MIRROR_WORKER.md` and `DEPLOY_RUNTIME_NODE.md` for production deployments
4. **Recovery Testing**: Run E2E recovery tests to verify zero-support flows

## SLO Targets

### Mirror Worker
- Uptime: 99.9% (8.76 hours downtime/year)
- Event processing latency: < 5 seconds
- Health check response: < 100ms
- Replay time: < 10 minutes for 7-day checkpoint

### Runtime Node
- Uptime: 99.5% (43.8 hours downtime/year)
- Queue processing latency: < 30 seconds
- Execution latency: < 60 seconds for simple plans
- Health check response: < 100ms

---

**v1.10 Launch-Ready Complete**
