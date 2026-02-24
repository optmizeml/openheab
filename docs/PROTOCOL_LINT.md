# Protocol Lint Documentation

Protocol lint enforces that all external/public coordination endpoints return ONLY `OperationalState` structures (or arrays of `OperationalState`). This ensures protocol compliance and prevents decision objects from leaking to external systems.

## Allowlist Categories

Routes matching these patterns are allowlisted (may return non-OperationalState JSON):

### Internal Admin (`/^app\/api\/admin\//`)
- **Purpose**: System administration endpoints (kill switch, settings)
- **Auth**: Bearer token (KILL_SWITCH_SECRET or service role)
- **Privacy**: No secrets exposed; system metadata only
- **Examples**: `/api/admin/kill-switch`

### Internal Analytics (`/^app\/api\/analytics\//`)
- **Purpose**: Internal analytics UI dashboards
- **Auth**: Session-based (should be restricted to internal users)
- **Privacy**: Aggregated metrics only; no PII
- **Examples**: `/api/analytics/stats`, `/api/analytics/track`

### Organization Routes (`/^app\/api\/org\//`)
- **Purpose**: Organization-scoped UI endpoints
- **Auth**: Org membership required
- **Privacy**: Org-scoped data only

### Audit Routes (`/^app\/api\/audit\//`)
- **Purpose**: Audit trail and compliance
- **Auth**: Service role or org admin
- **Privacy**: Audit logs only

### Enrollment (`/^app\/api\/enrollment\//`)
- **Purpose**: Evidence infrastructure (enrollment packs)
- **Auth**: Varies by endpoint
- **Privacy**: Enrollment metadata only

### Internal (`/^app\/api\/internal\//`)
- **Purpose**: Internal service-to-service communication
- **Auth**: Service role
- **Privacy**: Internal payloads only

### Sidecar (`/^app\/api\/sidecar\//`)
- **Purpose**: Universal runtime mesh (device token, plan, report)
- **Auth**: Device token (ephemeral, TTL 10 min) or org auth
- **Privacy**: No credentials; proof hashes and action results only

### Verification (`/^app\/api\/verify\//`)
- **Purpose**: Public verification endpoints (evidence infrastructure)
- **Auth**: Public (verification tokens)
- **Privacy**: Proof artifacts only; no secrets

## Rules

1. **External protocol surfaces** (not allowlisted) MUST return `OperationalState` or arrays of `OperationalState`.
2. **Allowlisted routes** must be:
   - Auth-protected (unless explicitly public verification)
   - Privacy-safe (no secrets, no PII unless necessary)
   - NOT returning decision objects (`{decision:...}`, `{allowed:...}`, etc.) on external surfaces
3. **Evidence endpoints** may return proof artifacts but must be allowlisted and privacy-safe.

## Adding New Allowlist Patterns

When adding a new internal route pattern:
1. Add pattern to `INTERNAL_ROUTE_PATTERNS` in `scripts/protocol-lint.ts`
2. Document the category, purpose, auth model, and privacy guarantees in this file
3. Ensure the route is auth-protected
4. Ensure no secrets or PII are exposed
