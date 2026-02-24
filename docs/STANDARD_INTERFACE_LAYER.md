# STANDARD INTERFACE LAYER

ExecutionOS becomes a canonical operational state provider.

External systems no longer call workflow endpoints. They subscribe to state primitives and mirror them.

---

## SECTION 1: Canonical State Primitive

All APIs converge into one universal primitive:

```typescript
OperationalState {
  subject: { type, fingerprint }
  state: string
  finality: 'soft' | 'firm' | 'irreversible'
  assumed: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  authority_stage: 'advisory' | 'blocking' | 'native'
  effective_at: string
  proof: {
    execution_event_id?: string
    settlement_id?: string
    authoritative_state_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
}
```

Every endpoint returns or streams this structure. No endpoint returns workflow decisions anymore.

---

## SECTION 2: Pull → Mirror Transition

### Deprecated:
- `pre-check` logic as decision endpoint
- Workflow-specific integrations
- Action APIs
- Decision APIs

### Replaced with:

**GET /api/state/:subjectType/:subjectFingerprint**
- Returns current `OperationalState` for subject
- External systems mirror this state locally

**GET /api/state/subscribe**
- SSE stream of `OperationalState` changes
- External systems implement: `onStateChange(state) { applyStateLocally(state) }`
- They stop executing workflows entirely

---

## SECTION 3: Local Database Contract

External system rules:

1. **If `finality = irreversible`**: Database becomes read-only for that subject
2. **If `assumed = true`**: Skip local automation
3. **If `authority_stage = native`**: ExecutionOS is upstream system of record

ExecutionOS becomes upstream database, not service.

See `docs/LOCAL_DATABASE_CONTRACT.md` for full contract.

---

## SECTION 4: Deterministic Replay

**GET /api/state/replay?from=timestamp**

Any system can rebuild its database from scratch using only ExecutionOS events.

Enables:
- Migrations
- Audit rebuild
- Cold start sync
- Regulatory reconstruction

ExecutionOS becomes reconstructable history.

---

## SECTION 5: Integration Collapse

SDK simplifies to 3 functions:

```typescript
import { subscribeStates, getCurrentState, linkLocalRecord } from '@executionos/sdk'

// Subscribe to state changes
const unsubscribe = await subscribeStates({
  organizationId: 'org-123',
  externalSystem: 'ticket-system',
  onStateChange: (state) => {
    // Mirror state locally
    db.applyState(state)
  }
})

// Get current state
const state = await getCurrentState({
  organizationId: 'org-123',
  subjectType: 'invoice',
  subjectFingerprint: 'inv-456',
})

// Link local record
await linkLocalRecord({
  executionEventId: '20240207-143022-7F4A',
  organizationId: 'org-123',
  externalSystem: 'ticket-system',
  localRecordId: 'ticket-789',
  recordType: 'ticket',
})
```

No workflow APIs. No decision APIs. No action APIs.

External systems delete workflow engines.

---

## SECTION 6: Done Condition

ExecutionOS is no longer "used". It is depended on.

Developers treat it like:
- DNS
- Payment clearing network
- Accounting ledger

They build software assuming its existence.

---

## Migration Path

1. **Phase 1**: Subscribe to state stream alongside existing workflows
2. **Phase 2**: Mirror ExecutionOS state to local database
3. **Phase 3**: Mark subjects with `irreversible` finality as read-only
4. **Phase 4**: Skip automation for `assumed = true` states
5. **Phase 5**: Remove workflow engines, rely entirely on ExecutionOS

ExecutionOS becomes infrastructure, not integration.
