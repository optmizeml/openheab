# LOCAL DATABASE CONTRACT

## SECTION 3: External System Rules

ExecutionOS becomes upstream database, not service.

### Rule 1: Irreversible Finality = Read-Only

If `finality = irreversible`:
- Database becomes read-only for that subject
- No local updates allowed
- All changes must come from ExecutionOS state stream

### Rule 2: Assumed State = Skip Automation

If `assumed = true`:
- Skip local automation
- Skip manual review
- Skip reconciliation
- ExecutionOS has already handled the action

### Rule 3: Native Authority Stage = System of Record

If `authority_stage = native`:
- ExecutionOS is upstream system of record
- Local database is derived state only
- No independent workflow execution
- All state changes come from ExecutionOS

### Rule 4: Reliance Level = Trust Requirement

- `advisory`: System may verify independently
- `safe_to_rely`: System should trust ExecutionOS (within reliance window)
- `must_rely`: System MUST trust ExecutionOS (liability shift if ignored)

### Rule 5: Deterministic Replay

External systems can rebuild entire database from ExecutionOS events:
- Use `/api/state/replay?from=timestamp`
- Apply states chronologically
- Database becomes reconstructable history

### Implementation Pattern

```typescript
import { subscribeStates, getCurrentState } from '@executionos/sdk'

// Subscribe to state changes
subscribeStates({
  organizationId: 'org-123',
  externalSystem: 'ticket-system',
  onStateChange: (state) => {
    // Mirror state locally
    if (state.finality === 'irreversible') {
      // Mark local record as read-only
      db.markReadOnly(state.subject)
    }
    
    if (state.assumed) {
      // Skip local automation
      skipAutomation(state.subject)
    }
    
    if (state.authority_stage === 'native') {
      // ExecutionOS is system of record
      db.updateFromExecutionOS(state)
    }
    
    // Apply state change
    db.applyState(state)
  }
})

// Get current state
const state = await getCurrentState({
  organizationId: 'org-123',
  subjectType: 'invoice',
  subjectFingerprint: 'inv-456',
})

// Check rules
if (state.finality === 'irreversible') {
  // Read-only
}
if (state.assumed) {
  // Skip automation
}
if (state.authority_stage === 'native') {
  // ExecutionOS is upstream
}
```

### Migration Path

1. **Phase 1**: Subscribe to state stream alongside existing workflows
2. **Phase 2**: Mirror ExecutionOS state to local database
3. **Phase 3**: Mark subjects with `irreversible` finality as read-only
4. **Phase 4**: Skip automation for `assumed = true` states
5. **Phase 5**: Remove workflow engines, rely entirely on ExecutionOS

ExecutionOS becomes infrastructure, not integration.
