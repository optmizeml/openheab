# Incident Response Guide

## Overview

ExecutionOS includes built-in safety mechanisms for incident response: kill switches, circuit breakers, and telemetry.

## Kill Switches

**Location**: `lib/execution/kill-switch.ts`

- Global kill switch: Disables execution system-wide
- Per-org kill switch: Disables execution for specific organization
- Checked before every execution attempt

**Usage**:

```typescript
import { checkExecutionStatus } from '@/lib/execution/kill-switch'

const status = await checkExecutionStatus(supabase, orgId)
if (!status.allowed) {
  // Execution blocked: status.reasonCode
}
```

## Circuit Breakers

**Location**: `lib/execution/circuit-breaker.ts`

- Per-provider failure protection
- Automatically opens after repeated failures
- Prevents cascading vendor failures

**States**:

- `closed`: Normal operation
- `open`: Blocked after ≥5 failures in 5 minutes
- `half_open`: Testing recovery after 10-minute cooldown

**Manual Override**:

```sql
-- Force close circuit breaker
UPDATE provider_circuit_breakers
SET state = 'closed', failure_count_5m = 0
WHERE organization_id = 'org-id' AND provider = 'slack';
```

## Telemetry

**Execution Feed**: `lib/execution/feed-writer.ts`

- Human-readable activity stream
- Deterministic summaries (no secrets/PII)
- Includes undo window for pending execution

**Metrics**: `lib/invariants/metrics.ts`

- Protocol-level metrics (7-day rolling windows)
- Examples: `execution_connector_ok_7d`, `execution_blocked_missing_scope_7d`

**Diagnosis**: `GET /api/org/[id]/execution/diagnose`

- Self-service diagnosis endpoint
- Returns prioritized blocking reasons
- No secrets

## Incident Response Checklist

1. **Check Guardian Mode**: `lib/guardian/mode.ts`
   - `halted` or `unsafe`: System-wide halt
   - `degraded`: Non-destructive only

2. **Check Kill Switches**: `lib/execution/kill-switch.ts`
   - Global: System-wide disable
   - Per-org: Organization-specific disable

3. **Check Circuit Breakers**: `lib/execution/circuit-breaker.ts`
   - Per-provider state
   - Auto-recovery after cooldown

4. **Check Execution Feed**: `GET /api/org/[id]/execution/diagnose`
   - Recent feed events
   - Recent run status
   - Blocking reasons

5. **Check Telemetry**: Protocol metrics
   - Failure rates
   - Block rates
   - Budget usage

## Recovery Procedures

### Circuit Breaker Recovery

1. Wait for automatic cooldown (10 minutes)
2. Or manually close: `UPDATE provider_circuit_breakers SET state = 'closed' WHERE ...`
3. Monitor next execution attempt

### Kill Switch Recovery

1. Disable kill switch: `UPDATE org_execution_overrides SET kill_switch = false WHERE ...`
2. Or disable global: Update guardian mode
3. Execution resumes immediately

### Provider Failure Recovery

1. Check circuit breaker status
2. Verify provider API status
3. If provider is healthy, manually close circuit breaker
4. Execution resumes automatically
