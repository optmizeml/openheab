# Protocol Lint V2 — Two-Tier Enforcement

Protocol lint V2 enforces ExecutionOS protocol compliance with two modes:

## Modes

### STRICT MODE (default, CI)
- **Scope**: EXTERNAL_PROTOCOL routes only
- **Enforcement**: MUST return OperationalState (or arrays of OperationalState)
- **Failure**: Blocks CI if violations found
- **Usage**: `npm run protocol:lint` (default)

### INTERNAL MODE (informational)
- **Scope**: INTERNAL_UI, INTERNAL_CONTROL, EVIDENCE_INFRA routes
- **Enforcement**: Reports auth/privacy issues but doesn't block CI
- **Usage**: `npm run protocol:lint:internal`

## Route Classifications

**Valid classifications**: `EXTERNAL_PROTOCOL`, `INTERNAL_UI`, `EVIDENCE_INFRA`, `INTERNAL_CONTROL`

**Note**: `PUBLIC` is not a valid classification. Public endpoints that are not OperationalState are `EVIDENCE_INFRA`. Auth-required endpoints are `INTERNAL_UI` even if the URL path includes `/public`.

### EXTERNAL_PROTOCOL
- **Default**: Any route under `app/api` not explicitly classified
- **Requirement**: MUST return OperationalState only
- **Example**: `/api/state/[subjectType]/[subjectFingerprint]`

### INTERNAL_UI
- **Pattern**: Routes under `/api/org/**` or `/api/internal/**`
- **Requirement**: Must be auth-protected, privacy-safe
- **May return**: Non-OperationalState JSON (for UI convenience)
- **Example**: `/api/org/[id]/integrations/connectors`

### EVIDENCE_INFRA
- **Pattern**: Routes under `/api/verify/**`, `/api/audit/**`, `/api/enrollment/**`, `/api/origination/**`
- **Also**: Public cacheable endpoints that are not OperationalState (e.g., `/api/public/reference/**`, `/api/public/protocol`)
- **Requirement**: Public proof documents only (no secrets/PII), cacheable
- **May return**: Proof artifacts (receipts, audit logs, verification docs), protocol specs, bootstrap docs
- **Example**: `/api/verify/event/[id]`, `/api/public/reference/[executionEventId]`
- **Note**: Public endpoints that are not OperationalState MUST be EVIDENCE_INFRA, not a new classification

### INTERNAL_CONTROL
- **Pattern**: Routes under `/api/sidecar/**` or `/api/connectors/**`
- **Requirement**: Auth/device-token protected, no decision objects
- **May return**: OperationalState + internal plan payloads
- **Example**: `/api/sidecar/plan`, `/api/connectors/[system]/test`

## Declaring Route Classification

Add to your route file:

```typescript
export const ROUTE_CLASS: RouteClassification = 'EXTERNAL_PROTOCOL'
```

If missing, classification is inferred from path patterns (defaults to EXTERNAL_PROTOCOL for safety).

## Auto-Triage

Run `npm run protocol:triage` to:
- Detect auto-fixable patterns (`{success: true}`, decision objects)
- Generate prioritized backlog (`docs/PROTOCOL_TODO_BACKLOG.md`)
- Recommend actions for each violation

## Examples

### ✅ Correct: EXTERNAL_PROTOCOL route
```typescript
import { respond } from '@/lib/protocol/respond'
import { buildOperationalState } from '@/lib/standard/state-primitive'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL'

export async function GET(request: NextRequest) {
  const state = await buildOperationalState({...})
  return respond(state)
}
```

### ✅ Correct: INTERNAL_UI route
```typescript
import { requireAuth } from '@/lib/api-utils/auth'

export const ROUTE_CLASS = 'INTERNAL_UI'

export async function GET(request: NextRequest) {
  await requireAuth(request) // Auth required
  return NextResponse.json({ data: [...] }) // OK for internal UI
}
```

### ❌ Wrong: Decision object
```typescript
// DON'T DO THIS
return NextResponse.json({ allowed: true, decision: 'approve' })
```

### ✅ Correct: Use OperationalState
```typescript
import { respondConflict } from '@/lib/protocol/respond'

return respondConflict({
  subject: { type: 'action', fingerprint: actionId },
  message: 'Action requires approval'
})
```

## Migration Path

1. **Run triage**: `npm run protocol:triage`
2. **Review backlog**: `docs/PROTOCOL_TODO_BACKLOG.md`
3. **Auto-fix safe patterns**: Use triage recommendations
4. **Add ROUTE_CLASS**: Declare classification for ambiguous routes
5. **Refactor to OperationalState**: For EXTERNAL_PROTOCOL routes

## Enforcement

- **ESLint**: Prevents `NextResponse` import and decision object patterns
- **CI**: STRICT mode blocks on EXTERNAL_PROTOCOL violations
- **Development**: INTERNAL mode reports issues without blocking
