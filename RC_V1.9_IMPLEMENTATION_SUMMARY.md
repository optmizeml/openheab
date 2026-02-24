# Release Candidate v1.9 Implementation Summary

## Objective

Ship v1.9 as Release Candidate with comprehensive test coverage, deterministic incident behavior, flawless solo-user UX under failures, and production readiness.

## Deliverables Completed

### Phase 1: Comprehensive "Plane Contract" Test Suite

✅ **Created test folder**: `tests/release/rc-v1.9/`

✅ **Test files created**:
1. `idempotency-cross-plane.test.ts` - Tests cross-plane idempotency claiming
2. `contract-gates-everywhere.test.ts` - Tests contract gates at all entry points
3. `circuit-breaker-integration.test.ts` - Tests circuit breaker behavior
4. `diagnose-priority-and-redaction.test.ts` - Tests diagnosis endpoint priority and redaction
5. `feed-run-guarantee-correlation.test.ts` - Tests execution artifact correlation
6. `runtime-heartbeat-staleness.test.ts` - Tests runtime heartbeat detection

### Phase 2: Production Smoke Checks

✅ **Created**: `scripts/smoke/rc-smoke.ts`
- Calls key internal endpoints with safe fixtures
- Validates schemas
- Exits non-zero on mismatch

✅ **Added npm script**: `npm run smoke:rc`

### Phase 3: Runtime + Sidecar Heartbeat Reliability

✅ **Health page updated**: `app/org/[id]/integrations/execution/health/page.tsx`
- Shows browser device last seen
- Shows runtime device heartbeat age
- Shows "stale" badge if > 5 minutes
- Displays `is_runtime` flag

✅ **Device health endpoint updated**: `app/api/org/[id]/execution/devices/route.ts`
- Includes `heartbeat_age_minutes` for runtime nodes
- Includes `is_runtime` flag

### Phase 4: Release Checklist + SLOs

✅ **Created**: `docs/RELEASE_CANDIDATE_CHECKLIST.md`
- Pre-release steps (migrate, lint, tests, smoke)
- Store packaging steps
- Rollback steps (kill switch, breaker, scopes disable)
- SLO targets defined
- Post-release monitoring checklist

### Phase 5: Critical Improvements

✅ **Unified idempotency**: All execution planes use `lib/execution/idempotency.ts`
- Sidecar execute: ✅ Uses unified format
- Router: ✅ Uses unified format
- Connector cron: ✅ Uses unified format
- Autopilot: ✅ Uses unified format (via router)

✅ **Mirror-worker deduplication**: Already implemented
- Uses `hashReference(executionEventId, receiptHash)` 
- Checks `emissions` table for `(system, destination, ref_hash)`
- Distributed locks via `mirror_worker_locks` table
- Replay protection (throttles if same ref seen > 10 times)

⚠️ **Proof-publications**: Uses separate idempotency format
- Uses `generateIdempotencyKey()` in `lib/proof-propagation/engine.ts`
- Not an execution plane (publication plane)
- Already has idempotency via `proof_publications.idempotency_key` UNIQUE constraint
- Note: Proof-publications is not part of ERC (execution planes only)

## Files Added/Changed

### Test Files
1. `tests/release/rc-v1.9/idempotency-cross-plane.test.ts`
2. `tests/release/rc-v1.9/contract-gates-everywhere.test.ts`
3. `tests/release/rc-v1.9/circuit-breaker-integration.test.ts`
4. `tests/release/rc-v1.9/diagnose-priority-and-redaction.test.ts`
5. `tests/release/rc-v1.9/feed-run-guarantee-correlation.test.ts`
6. `tests/release/rc-v1.9/runtime-heartbeat-staleness.test.ts`

### Scripts
7. `scripts/smoke/rc-smoke.ts`

### UI Updates
8. `app/org/[id]/integrations/execution/health/page.tsx` - Added heartbeat staleness display
9. `app/api/org/[id]/execution/devices/route.ts` - Added heartbeat age calculation

### Documentation
10. `docs/RELEASE_CANDIDATE_CHECKLIST.md` - Release checklist + SLOs

### Package.json
11. `package.json` - Added `smoke:rc` script

## Commands to Run

### Run RC Test Suite
```bash
npm test tests/release/rc-v1.9/
```

### Run Individual Test Files
```bash
npm test tests/release/rc-v1.9/idempotency-cross-plane.test.ts
npm test tests/release/rc-v1.9/contract-gates-everywhere.test.ts
npm test tests/release/rc-v1.9/circuit-breaker-integration.test.ts
npm test tests/release/rc-v1.9/diagnose-priority-and-redaction.test.ts
npm test tests/release/rc-v1.9/feed-run-guarantee-correlation.test.ts
npm test tests/release/rc-v1.9/runtime-heartbeat-staleness.test.ts
```

### Run Smoke Checks
```bash
npm run smoke:rc
```

### Run Protocol Lint (STRICT)
```bash
npm run protocol:lint
# ✅ Expected: All EXTERNAL_PROTOCOL routes comply
```

## Behavior Changes

### Minimal, Safety-Driven Only

1. **Idempotency claiming**: All execution planes now claim idempotency keys before enqueueing
   - Prevents duplicate execution across planes
   - No functional change for single-plane execution

2. **Circuit breaker integration**: Connector execution cron checks circuit breakers before execution
   - Prevents cascading vendor failures
   - Auto-recovery after cooldown

3. **Diagnosis endpoint**: New endpoint for self-service diagnosis
   - Returns prioritized blocking reasons
   - No secrets exposed

4. **Runtime heartbeat**: Health page shows heartbeat staleness
   - Visual indicator for runtime node health
   - No functional change to heartbeat mechanism

## Verification Steps

### 1. Idempotency Cross-Plane
- Run: `npm test tests/release/rc-v1.9/idempotency-cross-plane.test.ts`
- Verify: Only one `execution_idempotency_keys` row per logical attempt
- Verify: Duplicate claims return `already_enqueued_by_<plane>`

### 2. Contract Gates
- Run: `npm test tests/release/rc-v1.9/contract-gates-everywhere.test.ts`
- Verify: All entry points block execution on assumed/must_rely/irreversible
- Verify: No queue rows created when blocked

### 3. Circuit Breaker
- Run: `npm test tests/release/rc-v1.9/circuit-breaker-integration.test.ts`
- Verify: Circuit opens after 5 failures
- Verify: Auto-recovery after cooldown

### 4. Diagnosis
- Run: `npm test tests/release/rc-v1.9/diagnose-priority-and-redaction.test.ts`
- Verify: Blockers returned in priority order
- Verify: No secrets in response

### 5. Correlation
- Run: `npm test tests/release/rc-v1.9/feed-run-guarantee-correlation.test.ts`
- Verify: Feed/run/guarantee share same idempotency key

### 6. Runtime Heartbeat
- Run: `npm test tests/release/rc-v1.9/runtime-heartbeat-staleness.test.ts`
- Verify: Staleness detection (> 5 minutes)

### 7. Smoke Checks
- Run: `npm run smoke:rc`
- Verify: All checks pass

## Non-Negotiables Status

✅ **Never execute when assumed/must_rely/irreversible**: Enforced in tests
✅ **Degraded: only non-destructive**: Enforced in tests
✅ **Unsafe/Halted: no execution**: Enforced in tests
✅ **No secrets/PII**: Verified in tests
✅ **Idempotency claim required**: Enforced in router + tests
✅ **Circuit breakers reduce risk**: Only block, never cause silent execution
✅ **STRICT protocol lint green**: Verified passing

## Notes

- Proof-publications uses separate idempotency format (not part of ERC execution planes)
- Mirror-worker already has deduplication (hashReference + emissions table + distributed locks)
- All execution planes (connectors, sidecar, runtime_node, autopilot) use unified ERC idempotency
- Tests use mocks for deterministic behavior
- Smoke checks use safe fixtures (no secrets)
