# UI Hardening Integration Status

## ✅ Completed

1. **Core Infrastructure**
   - ✅ `lib/executeos/ui-model.ts` - ExecutionUIModel (single source of truth)
   - ✅ `lib/executeos/event-store.ts` - Event store with ordering/dedup
   - ✅ `lib/executeos/submission-lock.ts` - Anti double-submit
   - ✅ `lib/executeos/server-snapshot.ts` - Server snapshot polling
   - ✅ `lib/executeos/ui-controller.ts` - Consolidated watchdogs
   - ✅ `lib/executeos/black-box-recorder.ts` - Debug export
   - ✅ `components/executeos/state-shell.tsx` - Rendering invariants (updated with stream status banner)
   - ✅ `lib/executeos/use-execution-ui.ts` - Main hook (PHASE 1 complete)

2. **Tests**
   - ✅ `lib/executeos/ui-model.test.ts` - Contract tests
   - ✅ `components/executeos/state-shell.test.tsx` - Rendering tests

3. **Documentation**
   - ✅ `docs/UI_RELIABILITY_HARDENING.md` - Architecture docs
   - ✅ `docs/UI_HARDENING_INTEGRATION_GUIDE.md` - Integration guide

## 🔄 In Progress / Remaining

### PHASE 2: Integrate Hook into chat-interface.tsx

**Status:** Hook created, needs integration into chat-interface.tsx

**Required Changes:**
1. Import `useExecutionUI` hook
2. Replace reducer with hook usage
3. Update submit handler to use `actions.submitIntent`
4. Update SSE event handling to go through hook's `ingestEvent`
5. Remove ad-hoc watchdogs (lines ~237-301)
6. Replace `<OsPanel>` with `<StateShell>` (line ~1855)

**Example Integration Pattern:**

```typescript
// At top of ChatInterface component:
import { useExecutionUI } from '@/lib/executeos/use-execution-ui'
import { StateShell } from './state-shell'

export function ChatInterface({ userId, ... }: ChatInterfaceProps) {
  // Replace reducer with hook
  const { uiModel, state, actions, watchdog } = useExecutionUI({
    userId,
    sessionId: selectedThreadId,
  })

  // Remove: const [ui, dispatch] = useReducer(...)
  // Remove: const uiState = useMemo(() => deriveUiState(...), [...])

  // Update submit handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const textToSubmit = input.trim()
    if (!textToSubmit || state.submitLock.locked) return
    
    await actions.submitIntent(textToSubmit, {
      source: 'chat_input',
      threadId: selectedThreadId,
    })
    
    // Hook handles lock, intent receipt
    // Component needs to call actions.connectToExecutionStream when goalId/runId available
  }

  // Replace OsPanel with StateShell
  return (
    <>
      {/* ... other UI ... */}
      <StateShell
        uiModel={uiModel}
        onApprove={actions.approve}
        onContinue={actions.continue}
        onClarify={actions.clarify}
        onStop={actions.stop}
        onRetryStream={actions.retryStream}
        onEditRequest={handleEditRequest}
        streamStatus={state.streamStatus}
        showStillConnecting={watchdog.showStillConnecting}
        showDebug={debugMode}
        onExportBlackBox={actions.exportBlackBox}
      />
    </>
  )
}
```

### PHASE 3: Update SSE Event Handling

**Status:** Hook has `connectToExecutionStream` that ingests events, but chat-interface.tsx still has its own SSE handler

**Required Changes:**
1. Update `connectToExecutionStream` in chat-interface.tsx to use hook's version
2. Or pass hook's `actions.connectToExecutionStream` to components that need it
3. Ensure all SSE events go through `ingestEvent` (already handled by hook)

### PHASE 4: Remove Legacy Code

**Status:** Not started

**Files to Update:**
- `components/executeos/chat-interface.tsx` - Remove deriveUiState import, OsPanel import, ad-hoc watchdogs
- Search codebase for other `deriveUiState` usages
- Search codebase for other `OsPanel` usages

### PHASE 5: Integration Test

**Status:** Not started

**File:** `components/executeos/chat-interface.integration.test.tsx`

**Test Scenarios:**
- Submit → "Handling..." within 300ms, never blank
- Slow SSE → "Still connecting" banner
- Offline → OFFLINE state with Retry
- Refresh mid-run → reconstructs from snapshot
- Double submit → blocked by lock
- Out-of-order events → no regression

## Next Steps

1. **Complete PHASE 2** - Integrate hook into chat-interface.tsx
   - This is the critical step that wires everything together
   - Follow the example pattern above
   - Test manually after each change

2. **Complete PHASE 3** - Ensure SSE goes through hook
   - Update connectToExecutionStream calls
   - Verify events are ingested correctly

3. **Complete PHASE 4** - Remove legacy code
   - Search and remove deriveUiState imports
   - Search and remove OsPanel imports
   - Remove ad-hoc watchdogs

4. **Complete PHASE 5** - Add integration test
   - Create test file
   - Mock SSE delays
   - Assert invariants

## Testing Checklist

After integration:
- [ ] Submit shows "Handling..." immediately, never blank
- [ ] Slow SSE shows "Still connecting" after 1.5s
- [ ] Offline shows OFFLINE state with Retry button
- [ ] Refresh mid-run reconstructs correctly
- [ ] Double submit is blocked
- [ ] Out-of-order events don't regress UI
- [ ] Terminal events prevent regression
- [ ] Server snapshot polling works when offline
- [ ] Black box export works in dev mode

## Notes

- The hook (`useExecutionUI`) is complete and ready to use
- StateShell is updated with stream status banner support
- All core infrastructure is in place
- Main remaining work is integration into chat-interface.tsx
- chat-interface.tsx is large (2500+ lines), so integration should be done incrementally
