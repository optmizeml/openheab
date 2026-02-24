# INTEGRATION COLLAPSE CONTRACT

**ExecutionOS Integration Collapse: When Your Code Deletes Itself**

This document describes when and how external systems should delete their workflow logic and become passive mirror systems.

---

## What is Integration Collapse?

Integration Collapse occurs when ExecutionOS becomes so reliable that external systems no longer need to:
- Poll for state changes
- Implement workflow logic
- Handle reconciliation
- Manage retries
- Store duplicate state

**The system becomes a passive mirror of ExecutionOS state.**

---

## When Should Integration Collapse Occur?

### Condition 1: Authority Stage = Native

When `authority_stage = native`:
- ExecutionOS performs the outcome directly
- External system should delete workflow logic
- System becomes read-only mirror

### Condition 2: Execution Mode = Native Required

When `execution_mode = native_required`:
- External system MUST use delegation endpoint
- Local execution attempts are denied
- System must become passive or delegate

### Condition 3: System Mode Target = Passive

When `system_mode_target = passive`:
- System should mirror ExecutionOS state only
- No local automation
- No workflow execution
- Subscribe to state stream and mirror

---

## How to Detect Integration Collapse

### Check Convergence Policy

```typescript
import { getConvergencePolicy } from '@executionos/sdk'

const policy = await getConvergencePolicy({
  organizationId: '...',
  externalSystem: 'my-system',
  workflowName: 'payment-processing',
})

if (policy.authorityStage === 'native' || policy.executionMode === 'native_required') {
  // Integration collapse recommended
}
```

### Check Headers

All ExecutionOS responses include:

```
X-ExecutionOS-Integration-Collapse: true|false
```

If `true`, integration collapse is recommended.

---

## Integration Collapse Steps

### Step 1: Delete Workflow Logic

Remove:
- Workflow state machines
- Retry logic
- Reconciliation jobs
- Polling loops
- State storage (except mirror)

### Step 2: Subscribe to State Stream

```typescript
import { subscribeStates } from '@executionos/sdk'

const unsubscribe = await subscribeStates({
  organizationId: '...',
  externalSystem: 'my-system',
  subjectTypes: ['invoice', 'subscription'],
  onStateChange: (state) => {
    // Mirror state to local database
    await mirrorState(state)
  },
})
```

### Step 3: Mirror State Locally

```typescript
async function mirrorState(state: OperationalState) {
  // If finality = irreversible, treat as read-only
  if (state.finality === 'irreversible') {
    await db.upsert({
      table: 'mirrored_states',
      data: {
        subject_type: state.subject.type,
        subject_fingerprint: state.subject.fingerprint,
        state: state.state,
        canonical: state.canonical,
        execution_event_id: state.proof.execution_event_id,
        updated_at: state.effective_at,
      },
    })
  }
}
```

### Step 4: Use Replay for Bootstrap

```typescript
import { replayStates } from '@executionos/sdk'

// Rebuild database from ExecutionOS history
const states = await replayStates({
  organizationId: '...',
  fromTimestamp: new Date('2024-01-01'),
})

for (const state of states) {
  await mirrorState(state)
}
```

---

## Required Headers

When integration collapse is active, include:

```
X-ExecutionOS-Integration-Collapse: true
X-ExecutionOS-System-Mode: passive
X-ExecutionOS-Authority-Stage: native
```

---

## Benefits

- **Delete code**: Remove workflow logic
- **Stop polling**: Subscribe to state stream
- **No reconciliation**: ExecutionOS is source of truth
- **No retries**: ExecutionOS handles delivery
- **Simpler system**: Mirror state only

---

## Migration Path

1. **Phase 1**: Subscribe to state stream alongside existing logic
2. **Phase 2**: Verify state mirror matches local state
3. **Phase 3**: Delete workflow logic, keep mirror
4. **Phase 4**: Make mirror read-only for irreversible states

---

## SDK Functions

### `getConvergencePolicy()`

Returns current convergence policy for system/workflow.

### `shouldBecomePassive(policy)`

Returns `true` if `systemModeTarget = passive`.

### `shouldDeleteWorkflowLogic(policy)`

Returns `true` if `authorityStage = native` OR `executionMode = native_required`.

### `requiredHeaders(policy)`

Returns headers to include in requests.

---

## Example

```typescript
import { getConvergencePolicy, shouldDeleteWorkflowLogic, subscribeStates } from '@executionos/sdk'

const policy = await getConvergencePolicy({
  organizationId: orgId,
  externalSystem: 'payment-processor',
  workflowName: 'invoice-payment',
})

if (shouldDeleteWorkflowLogic(policy)) {
  console.log('Integration collapse: Deleting workflow logic')
  
  // Delete workflow code
  await deleteWorkflowLogic('invoice-payment')
  
  // Subscribe to state stream
  await subscribeStates({
    organizationId: orgId,
    externalSystem: 'payment-processor',
    subjectTypes: ['invoice'],
    onStateChange: mirrorState,
  })
  
  console.log('Now operating as passive mirror system')
}
```

---

## Safety Guarantees

- **No data loss**: Replay rebuilds from ExecutionOS history
- **Reversible**: Can re-enable workflow logic if needed
- **Auditable**: All state changes tracked in ExecutionOS
- **Reliable**: ExecutionOS handles delivery and retries

---

## When NOT to Collapse

- System has offline requirements
- System needs local state for performance
- System has regulatory requirements for local storage
- System is in degraded mode (delivery failures)

In these cases, continue using ExecutionOS as authoritative source but maintain local state.
