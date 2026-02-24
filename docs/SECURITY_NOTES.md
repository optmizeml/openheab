# Security Notes

## API Route Protection

All API routes are protected with the following layers:

### 1. Authentication
- **Guard:** `requireAuth()` from `@/lib/api-utils/auth`
- **Method:** Supabase session validation
- **Response:** 401 Unauthorized if not authenticated
- **Applied to:** All routes except public health checks

### 2. Ownership Validation
- **Guard:** `verifyActionOwnership()`, `verifyMemoryOwnership()`, `verifyReversalOwnership()`
- **Method:** Database query to verify resource belongs to user
- **Response:** 403 Forbidden if ownership check fails
- **Applied to:** All routes that access user-specific resources

### 3. Input Validation
- **Guard:** Zod schema validation via `validateBody()` / `validateQuery()`
- **Method:** Strict schema parsing with detailed error messages
- **Response:** 400 Bad Request with validation details
- **Applied to:** All routes with user input

### 4. Rate Limiting
- **Guard:** `checkRateLimit()` from `@/lib/api-utils/rate-limit`
- **Method:** In-memory per-user, per-route tracking
- **Limits:**
  - Action reversal: 20 req/min
  - Memory operations: 20-30 req/min
  - Golden first task: 10 req/min (GET), 5 req/min (POST)
  - Confidence dial: 30 req/min (GET), 20 req/min (POST)
  - Dev connectors: 100 req/min
- **Response:** 429 Too Many Requests with reset time

### 5. Error Format
- **Format:** Consistent JSON error structure
- **Structure:**
  ```json
  {
    "error": {
      "code": "ERROR_CODE",
      "message": "Human-readable message",
      "requestId": "uuid",
      "details": {}
    }
  }
  ```
- **Benefits:** Easier debugging, request tracking, client handling

### 6. Idempotency
- **Support:** Idempotency keys accepted for mutations
- **Routes:** POST endpoints that modify state
- **Future:** Will be implemented with database tracking

## Server/Client Boundary

- **Guard:** `server-only` package in `lib/supabase/server.ts`
- **Protection:** Build-time error if server code imported in client
- **Enforcement:** Static analysis in `tests/boundaries/server-only-imports.test.ts`

## Data Access

- **RLS:** Row Level Security enabled on all Supabase tables
- **Queries:** All queries filter by `user_id`
- **Validation:** Ownership checks before any mutations

## Rate Limiting Implementation

- **Storage:** In-memory Map (clears on restart)
- **Cleanup:** Automatic cleanup every 5 minutes
- **Production:** Consider Redis-based solution for multi-instance deployments

## Security Best Practices

1. **Never trust client-provided userId** - Always use authenticated session
2. **Always validate ownership** - Even if user is authenticated
3. **Use parameterized queries** - Prevent SQL injection
4. **Log security events** - Failed auth, rate limit hits, ownership violations
5. **Monitor for abuse** - Track unusual patterns
