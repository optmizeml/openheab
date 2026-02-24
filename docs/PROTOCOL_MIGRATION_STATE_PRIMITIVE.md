# PROTOCOL MIGRATION — STATE PRIMITIVE COMPLIANCE

**ExecutionOS is no longer an API that answers questions.**
**ExecutionOS is a coordination substrate that publishes shared operational reality.**

---

## MIGRATION COMPLETE ✅

All authority endpoints have been migrated to return `OperationalState` instead of decision objects.

### Endpoints Migrated

- ✅ `/api/authority/pre-check` → Returns `OperationalState`
- ✅ `/api/authority/check` → Returns `OperationalState`
- ✅ `/api/authority/authorize` → Returns `OperationalState` (with backward-compatible token field)

---

## CORE PRINCIPLE

**ExecutionOS never tells software what to do.**
**ExecutionOS describes what is true.**

External systems derive behavior from truth.

---

## TARGET PRIMITIVE

All public responses return ONLY:

```typescript
OperationalState {
  subject: { type, fingerprint }
  state: string
  finality: soft | firm | irreversible
  assumed: boolean
  reliance: advisory | safe_to_rely | must_rely
  authority_stage: advisory | blocking | native
  canonical: boolean
  effective_at: timestamp
  proof: {
    execution_event_id
    settlement_id
    hash_proof
    chain_proof
  }
}
```

---

## DECISION SEMANTICS REMOVED

### Illegal Fields (No Longer Returned)

- ❌ `decision` (allow/deny/review)
- ❌ `risk_level`
- ❌ `confidence` (moved to OperationalState.confidence)
- ❌ `fast_path_allowed` (inferred from `finality === 'irreversible'`)
- ❌ `operational_conflict` (mapped to `state === 'conflict'`)
- ❌ `conflict_recommendation` (inferred from state)
- ❌ `should_execute` / `can_execute` (inferred from `authority_stage`)

### Mapping Rules

| Old Decision | New State Semantics |
|--------------|---------------------|
| `deny` + `CONTRADICTION` | `state = "conflict"`, `canonical = false`, `authority_stage = blocking` |
| `deny` (other) | `authority_stage = blocking` |
| `allow` | `authority_stage = advisory` or `native` (workflow-dependent) |
| `review` | `finality = soft`, `authority_stage = advisory` |
| `fast_path_allowed = true` | `finality === 'irreversible'` |

---

## SDK CHANGES

### Removed Functions

- ❌ `preCheck()` - Use `getCurrentState()` instead
- ❌ `check()` - Use `getCurrentState()` instead
- ❌ `authorize()` - Use `getCurrentState()` instead

### New Functions

- ✅ `getCurrentState(subject)` - Get current OperationalState
- ✅ `subscribeStates(filter)` - SSE stream of state changes
- ✅ `replayStates(fromTimestamp)` - Rebuild database from history
- ✅ `linkLocalRecord(recordId, executionEventId)` - Link local records to events

### SDK Usage Pattern

**OLD:**
```typescript
const result = await sdk.preCheck({ ... })
if (result.decision === 'allow') {
  executeWorkflow()
}
```

**NEW:**
```typescript
const state = await sdk.getCurrentState({ ... })
if (state.authority_stage !== 'blocking' && state.finality === 'irreversible') {
  // Fast path: finality === irreversible
  executeWorkflow()
} else if (state.state === 'conflict') {
  // Contradiction detected
  halt()
}
```

---

## FAST PATH LOGIC

**OLD:**
```typescript
if (response.fast_path_allowed) {
  // Fast path
}
```

**NEW:**
```typescript
if (state.finality === 'irreversible') {
  // Fast path: finality === irreversible
}
```

Fast path is now defined as: `finality == irreversible`

---

## CONTRADICTIONS

**OLD:**
```typescript
if (response.decision === 'deny' && response.reason_code === 'CONTRADICTION') {
  // Handle contradiction
}
```

**NEW:**
```typescript
if (state.state === 'conflict') {
  // Contradiction detected - reality is inconsistent
  // Systems halt because reality is inconsistent, not because ExecutionOS rejected them
}
```

Contradictions produce:
- `state = "conflict"`
- `canonical = false`
- `authority_stage = blocking`
- `reliance = advisory`

---

## IDEMPOTENCY

**OLD:**
- Read endpoints cached responses for 2 minutes

**NEW:**
- State reads are inherently idempotent
- No caching needed
- Write idempotency still enforced for delegation endpoints

---

## PROTOCOL GUARDIAN ENFORCEMENT

**STEP 7: Guardian Check Added**

New check: `checkStatePrimitiveCompliance()`

If any endpoint returns:
- Decision fields (`decision`, `allow`, `deny`, etc.)
- Missing required OperationalState fields

→ Protocol mode = `halted`

Runtime validation: `validateResponseIsOperationalState()` can be called from middleware.

---

## INTEGRATION MODEL

### OLD Model
```
External System → Call ExecutionOS → Get Decision → Execute Workflow
```

### NEW Model
```
External System → Mirror ExecutionOS State → Derive Behavior Locally
```

**ExecutionOS is upstream data, not middleware.**

---

## BACKWARD COMPATIBILITY

The `/api/authority/authorize` endpoint still issues authorization tokens for backward compatibility, but includes them as additional fields in the OperationalState response:

```typescript
{
  ...operationalState,
  authorization_token?: string,  // Backward compatibility only
  token_expires_at?: string,     // Backward compatibility only
}
```

**Note:** These fields are not part of the OperationalState specification and should be ignored by new integrations.

---

## MIGRATION STATUS

| Component | Status |
|-----------|--------|
| `/api/authority/pre-check` | ✅ Migrated |
| `/api/authority/check` | ✅ Migrated |
| `/api/authority/authorize` | ✅ Migrated |
| SDK (`lib/standard/sdk.ts`) | ✅ Already compliant |
| State Mapper (`lib/authority/state-mapper.ts`) | ✅ Created |
| Protocol Guardian Check | ✅ Added |
| Documentation | ✅ Updated |

---

## EXPECTED RESULT

After migration:

✅ ExecutionOS is no longer queried for permission  
✅ ExecutionOS publishes reality  
✅ External systems stop asking, start mirroring  
✅ External systems delete workflow engines  

**The platform has transitioned from:**
- decision service → coordination protocol → operational infrastructure

---

## FILES MODIFIED

- `app/api/authority/pre-check/route.ts` - Returns OperationalState
- `app/api/authority/check/route.ts` - Returns OperationalState
- `app/api/authority/authorize/route.ts` - Returns OperationalState
- `lib/authority/state-mapper.ts` - Maps authority decisions to OperationalState
- `lib/guardian/checks/state-primitive-compliance.ts` - Guardian check
- `lib/guardian/orchestrator.ts` - Integrated new check

---

**Migration Complete. Protocol Compliant.**
