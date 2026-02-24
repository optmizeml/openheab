# Health Check Fix - Never Hangs

## Problem

The `/api/healthz` endpoint was hanging because:
1. Database queries had no timeout
2. External API checks (OpenAI, SerpAPI) could hang indefinitely
3. No per-check timeouts
4. Health check waited for all checks to complete

## Solution

Implemented fast, non-blocking health checks with hard timeouts.

### Key Features

1. **Hard Timeouts**
   - Per-check timeout: 1.5 seconds
   - Global timeout: 2 seconds total
   - Uses AbortController for cancellation

2. **Non-Blocking Checks**
   - Critical checks (env, DB): Must pass or fail fast
   - Non-critical checks (OpenAI, connectors): Can timeout → marked as "degraded"
   - Health check never waits for external APIs

3. **Fast Response**
   - Normal: < 1 second
   - Worst-case: < 2 seconds
   - Never hangs

4. **Per-Check Timings**
   - Each check reports its duration
   - Helps identify slow dependencies
   - Total duration included

5. **Dev Logging**
   - Logs which check timed out (dev only)
   - Helps debug slow checks

## Implementation

### Fast Health Check (`lib/validation/fast-health-check.ts`)

```typescript
// Each check runs with timeout
const result = await runCheckWithTimeout(
  'database',
  async () => checkDatabaseFast(),
  1500 // 1.5s timeout
)

// Non-critical checks can timeout → degraded
if (check.status === 'degraded') {
  // Continue, don't fail
}
```

### Health Endpoint (`app/api/healthz/route.ts`)

```typescript
// Global timeout ensures we never hang
const globalTimeout = setTimeout(() => {
  controller.abort()
}, 2000) // 2 seconds

// Run all checks with individual timeouts
const healthResult = await runFastHealthChecks()
```

## Response Format

```json
{
  "status": "ok" | "degraded" | "fail",
  "timestamp": "2024-01-01T00:00:00Z",
  "duration": 450,
  "checks": [
    {
      "name": "environment",
      "status": "ok",
      "duration": 5
    },
    {
      "name": "database",
      "status": "degraded",
      "duration": 1500,
      "error": "Timeout after 1500ms"
    }
  ],
  "summary": {
    "totalChecks": 4,
    "passed": 3,
    "degraded": 1,
    "failed": 0
  }
}
```

## Status Meanings

- **ok**: All checks passed
- **degraded**: Some non-critical checks timed out/failed (still operational)
- **fail**: Critical checks failed (env, DB)

## Testing

Run timeout tests:

```bash
npm test tests/healthz-timeout.test.ts
```

Tests verify:
- Health check responds within 2s even if DB times out
- Non-critical checks marked as degraded (not fail)
- Critical checks cause fail status
- Per-check timings included

## Debugging Slow Health Checks

### Check Individual Timings

```bash
curl http://localhost:3000/api/healthz | jq '.checks[] | {name, duration, status}'
```

### Identify Slow Check

Look for checks with `duration` > 1000ms:
- Database > 1s → DB connection issue
- OpenAI > 1s → Network/API issue
- Connectors > 1s → Config issue

### Common Issues

1. **Database Slow**
   - Check Supabase connection
   - Verify network/DNS
   - Check RLS policies (may cause slow queries)

2. **External API Slow**
   - Should be marked as degraded
   - Check API keys/config
   - Verify network connectivity

3. **Environment Check Slow**
   - Should be instant (< 10ms)
   - If slow, check env var loading

## Performance Targets

- **Normal**: < 500ms
- **Acceptable**: < 1000ms
- **Maximum**: < 2000ms (hard limit)
- **Never**: > 2000ms (will timeout)

## Migration from Old Health Check

The old `validateBoot()` is still available for detailed validation.
The new `runFastHealthChecks()` is used by `/api/healthz` for fast responses.

For detailed validation (dev panels, boot checks), use:
- `validateBoot()` - Full validation (can be slow)
- `runFastHealthChecks()` - Fast health check (never hangs)

---

**Status**: ✅ Health check will never hang
**Response Time**: < 2s guaranteed
**Tests**: ✅ Timeout scenarios covered
