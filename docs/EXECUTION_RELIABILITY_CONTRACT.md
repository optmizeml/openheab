# Execution Reliability Contract (ERC)

## Overview

The Execution Reliability Contract (ERC) ensures idempotency, replay defense, and deterministic correlation across all execution planes (connectors, sidecar, runtime_node, autopilot).

## Core Guarantees

1. **Idempotency**: No plane can double-execute the same logical attempt
2. **Replay Defense**: Duplicate requests or retries never double-execute
3. **Deterministic Correlation**: Runs, feed events, and guarantees reference the same idempotency key

## Implementation

### Phase 1: Unified Idempotency Key Format

**File**: `lib/execution/idempotency.ts`

- `buildExecutionIdempotencyKey()`: Canonical key builder used across all planes
- Format: `sha256(orgId|subjectType|subjectFingerprint|executionEventId|intentId|plane|mode|actionKeySequenceHash)` → first 32 hex chars
- Includes plane to ensure cross-plane uniqueness

**File**: `lib/execution/idempotency-claim.ts`

- `claimIdempotencyKey()`: Cross-plane claiming mechanism
- Prevents duplicate enqueue across planes
- Returns `{ claimed: true }` or `{ claimed: false, existingStatus, existingSource }`

**Database**: `supabase/migrations/196_execution_idempotency_keys.sql`

- `execution_idempotency_keys` table: Cross-plane claiming registry
- `request_idempotency_key` columns added to:
  - `connector_execution_queue`
  - `sidecar_plan_requests`
  - `execution_runs`

### Phase 2: Execution Correlation

**File**: `lib/execution/correlation.ts`

- `correlateExecution()`: Links runs, feed events, and guarantees via idempotency key
- Updates `execution_runs.request_idempotency_key`
- Updates `execution_feed_events.run_id`
- Updates `execution_idempotency_keys.run_id`

### Phase 3: Circuit Breakers

**File**: `lib/execution/circuit-breaker.ts`

- Per-provider failure protection
- States: `closed` (normal), `open` (blocked after failures), `half_open` (testing recovery)
- Opens after ≥5 failures in 5 minutes
- Half-open after 10-minute cooldown
- Closes on success

**Database**: `supabase/migrations/197_provider_circuit_breakers.sql`

- `provider_circuit_breakers` table: Per-org, per-provider state

**Integration**: `app/api/cron/connector-execution/route.ts`

- Checks circuit breaker before execution
- Records failures/successes
- Blocks execution when circuit is open

### Phase 4: Self-Diagnosis

**Endpoint**: `GET /api/org/[id]/execution/diagnose`

- Returns prioritized blocking reasons
- Categories: guardian, contract, scopes, budget, kill_switch, circuit_breaker, auth, runtime
- Includes recent feed events and run status
- No secrets, no UUID dumps

**UI**: `app/org/[id]/integrations/execution/diagnose/page.tsx`

- Self-service diagnosis page
- Input: subject type + fingerprint
- Output: Prioritized fix steps

### Phase 5: Runtime Node Hardening

**Heartbeat**: `app/api/sidecar/report/route.ts`

- Supports `heartbeat: true` parameter (no subject required)
- Updates `last_seen_at` for runtime devices

**Device Health**: `app/api/org/[id]/execution/devices/route.ts`

- Includes `heartbeat_age_minutes` for runtime nodes
- Includes `is_runtime` flag
- No secrets

## Usage

### Building Idempotency Keys

```typescript
import { buildExecutionIdempotencyKey } from '@/lib/execution/idempotency'

const key = buildExecutionIdempotencyKey({
  orgId: 'org-123',
  subjectType: 'invoice',
  subjectFingerprint: 'inv-456',
  executionEventId: 'evt-789',
  intentId: null,
  plane: 'connectors',
  mode: 'next',
  actionKeySequenceHash: 'abc123',
})
```

### Claiming Keys Before Enqueue

```typescript
import { claimIdempotencyKey } from '@/lib/execution/idempotency-claim'

const claimResult = await claimIdempotencyKey(supabase, orgId, key, 'connectors')
if (!claimResult.claimed) {
  // Already enqueued by another plane
  return { error: `already_enqueued_by_${claimResult.existingSource}` }
}
```

### Circuit Breaker Checks

```typescript
import { shouldBlock } from '@/lib/execution/circuit-breaker'

const breakerStatus = await shouldBlock(supabase, orgId, 'slack')
if (breakerStatus.blocked) {
  // Provider temporarily unavailable
  return { error: breakerStatus.reason, nextRetryAt: breakerStatus.nextRetryAt }
}
```

## Non-Negotiables

- Never execute when `assumed` OR `must_rely` OR `irreversible`
- Degraded: only non-destructive allowlist
- Unsafe/Halted: no execution; only evidence infra allowed
- No secrets in logs, UI, telemetry, exports
- Protocol lint STRICT remains green
