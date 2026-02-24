# Public Endpoint Security

Security hardening for public endpoints.

## Rate Limiting

**Endpoints:**
- `/api/public/reference/[executionEventId]`
- `/api/public/receipt/[receiptHash]`
- `/api/public/org/*`

**Limits:**
- 60 requests per minute per IP hash
- Returns `429` with `Retry-After` header

**IP Hashing:**
- Uses HMAC-SHA256 (no raw IP storage)
- Salted with `PUBLIC_RATE_LIMIT_SECRET`

## Reference Authenticity Checks

**Verification:**
1. Parse `executionos://ref/{id}` or `[Execution Reference] {id}`
2. Call `/api/public/reference/{id}` to verify
3. If not found → record as "invalid reference"
4. Do not emit invalid references

**Abuse Detection:**
- If same IP requests > N invalid references, record internal incident metric
- Track via `internal_metrics` table (not exposed to users)

## Spoof Defense

- References verified via public endpoint before emission
- Invalid references never propagated
- Rate limiting prevents enumeration attacks
