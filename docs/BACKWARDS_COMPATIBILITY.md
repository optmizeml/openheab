# Backwards Compatibility Policy

ExecutionOS maintains strict backwards compatibility for public endpoints and protocol contracts.

## Rules

### ExecutionOS MAY:

- **Add fields** to response objects
- **Add endpoints** to the public API
- **Add optional parameters** to existing endpoints
- **Increase cache TTLs** for public endpoints
- **Add new protocol versions** (with version bump)

### ExecutionOS MAY NOT:

- **Remove fields** from response objects
- **Change field semantics** (e.g., changing a boolean to a string)
- **Change header meaning** (e.g., changing what X-ExecutionOS-Protocol means)
- **Change finality definitions** (soft/firm/irreversible meanings)
- **Remove endpoints** from the public API
- **Change required fields** to optional (or vice versa) in a breaking way
- **Change response status codes** for the same conditions

## Breaking Changes

Breaking changes require a **protocol version bump**.

When a breaking change is necessary:

1. Increment `PROTOCOL_VERSION` in `lib/protocol/version.ts`
2. Update all public endpoints to return the new version
3. Document the breaking change in release notes
4. Provide migration path for consumers

## Versioning

Protocol version is communicated via:

- `X-ExecutionOS-Protocol` header (e.g., "1.0")
- `X-ExecutionOS-Semantics` header (e.g., "stable")
- `X-ExecutionOS-Stability` header (e.g., "guaranteed")

## Schema Evolution

JSON schemas in `/.well-known/executionos/` follow the same rules:

- Fields may be added (additive only)
- Fields may not be removed
- Field types may not change
- Required fields may not become optional (but optional fields may become required in new major versions)

## Examples

### ✅ Allowed Changes

```json
// Before
{
  "execution_event_id": "abc123",
  "status": "executed"
}

// After (additive)
{
  "execution_event_id": "abc123",
  "status": "executed",
  "new_field": "value"  // ✅ Allowed
}
```

### ❌ Disallowed Changes

```json
// Before
{
  "execution_event_id": "abc123",
  "status": "executed"
}

// After (breaking)
{
  "execution_event_id": "abc123"
  // ❌ Removed "status" field
}
```

## Enforcement

- Contract freeze tests in `tests/protocol/contract-shape.test.ts` enforce schema stability
- Protocol lint enforces header presence
- CI/CD blocks breaking changes

## Questions

If you need to make a change that might break compatibility:

1. Check if it can be additive instead
2. Consider a new endpoint/version
3. Consult the protocol maintainers
