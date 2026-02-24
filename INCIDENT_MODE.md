# Failure Budget & Incident Mode

## Overview

Tracks errors per connector and trips circuit breakers when thresholds are exceeded.

## Implementation

**File**: `lib/executeos/failure-budget.ts`

### Failure Budgets

- **Hour**: 10 errors per hour
- **Day**: 50 errors per day

### Circuit Breaker

When threshold exceeded:
1. Trip circuit breaker for connector
2. Switch tasks to fallback (browser or delegated)
3. Notify user: "Connector is unstable; switching approach."

## Recording Errors

```typescript
import { recordConnectorError } from '@/lib/executeos/failure-budget'

try {
  await connector.runAction(...)
} catch (error) {
  await recordConnectorError(
    connector.id,
    action,
    error.message,
    error.stack
  )
  // Check if circuit breaker should trip
}
```

## Circuit Breaker Check

```typescript
import { isCircuitBreakerTripped } from '@/lib/executeos/failure-budget'

if (await isCircuitBreakerTripped('hubspot')) {
  // Use browser fallback instead
  const browserConnector = connectorRegistry.getBrowserConnector()
  // ...
}
```

## User Experience

### When Circuit Breaker Trips

```
⚠️ Connector Unstable

HubSpot connector is experiencing errors. I'm switching to browser fallback for this task.

[Action continues via browser]
```

## Incident Dashboard

**URL**: `/dev/incidents` (dev only)

Shows:
- Top failing connectors (last 24h)
- Last 50 incidents with stack traces
- Export incident bundle (JSON)

## Database Schema

### connector_incidents

```sql
CREATE TABLE connector_incidents (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL,
  action TEXT NOT NULL,
  error TEXT NOT NULL,
  stack_trace TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### circuit_breakers

```sql
CREATE TABLE circuit_breakers (
  id TEXT PRIMARY KEY,
  connector_id TEXT NOT NULL,
  tripped BOOLEAN DEFAULT false,
  tripped_at TIMESTAMPTZ,
  reset_at TIMESTAMPTZ,
  reason TEXT
);
```

## Incident Bundle Export

Exports:
- All incidents (last 24h)
- Circuit breaker status
- Summary statistics

Format: JSON

## Status

✅ **Complete**: Failure Budget & Incident Mode
- Error tracking
- Failure budgets
- Circuit breakers
- Incident dashboard
- Bundle export

---

**Files**:
- `lib/executeos/failure-budget.ts`
- `app/dev/incidents/page.tsx`
- `supabase/migrations/030_failure_budget.sql`
