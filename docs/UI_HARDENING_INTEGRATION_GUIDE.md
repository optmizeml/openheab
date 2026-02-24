# UI Hardening Integration Guide

## Overview

This guide shows how to integrate the hardened UI components into `chat-interface.tsx`.

## Key Changes Required

### 1. Replace Hook Usage

**Before:**
```typescript
const [ui, dispatch] = useReducer(uiReducer, getInitialUiReducerState())
const uiState = useMemo(() => deriveUiState({ ... }), [...])
```

**After:**
```typescript
const { uiModel, state, actions, watchdog } = useExecutionUI({
  userId,
  sessionId: selectedThreadId,
})
```

### 2. Replace OsPanel with StateShell

**Before:**
```typescript
<OsPanel uiState={uiState} onApprove={...} onContinue={...} />
```

**After:**
```typescript
<StateShell 
  uiModel={uiModel} 
  onApprove={actions.approve}
  onContinue={actions.continue}
  onClarify={actions.clarify}
  onStop={actions.stop}
  onRetryStream={actions.retryStream}
  onEditRequest={handleEditRequest}
  showDebug={debugMode}
/>
```

### 3. Update Submit Handler

**Before:**
```typescript
const handleSubmit = async (e: React.FormEvent) => {
  // ... lots of logic
  dispatch({ kind: 'set_loading', data: { loading: true } })
  dispatch({ kind: 'set_submitted_at', data: { timestamp: submitTime } })
  // ... SSE handling
}
```

**After:**
```typescript
const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault()
  const textToSubmit = input.trim()
  if (!textToSubmit || state.submitLock.locked) return
  
  await actions.submitIntent(textToSubmit, {
    source: 'chat_input',
    threadId: selectedThreadId,
  })
  
  // Hook handles: lock, intent receipt, stream connection
  // Component just needs to call connectToExecutionStream when goalId/runId available
}
```

### 4. Remove Ad-Hoc Watchdogs

**Remove:**
- `useEffect` for "NO SILENCE GUARANTEE watchdog" (lines ~237-266)
- `useEffect` for "HEARTBEAT watchdog" (lines ~268-301)
- All `setStillConnectingBanner` logic
- All manual `connectionState` management

**The hook's `watchdog` provides:**
- `watchdog.timeSinceSubmit`
- `watchdog.timeSinceLastEvent`
- `watchdog.connectionState`
- `watchdog.showStillConnecting`
- `watchdog.shouldReconnect`

### 5. Update SSE Event Handling

**Before:**
```typescript
dispatch({
  kind: 'append_events',
  data: { events: [{ kind: event.kind, ... }] }
})
```

**After:**
```typescript
// Events are ingested through the hook's connectToExecutionStream
// Which calls ingestEvent internally
// No manual dispatch needed
```

### 6. Update Stream Connection

**Before:**
```typescript
const connectToExecutionStream = async (goalId, runId, signal, lastEventId) => {
  // ... manual SSE handling
  dispatch({ kind: 'append_events', ... })
}
```

**After:**
```typescript
// Use actions.connectToExecutionStream from hook
// Or let hook handle it automatically via watchdog.shouldReconnect
```

## Migration Checklist

- [ ] Import `useExecutionUI` hook
- [ ] Replace reducer with hook
- [ ] Replace `deriveUiState` with `uiModel` from hook
- [ ] Replace `<OsPanel>` with `<StateShell>`
- [ ] Update submit handler to use `actions.submitIntent`
- [ ] Remove ad-hoc watchdog `useEffect`s
- [ ] Remove manual `connectionState` management
- [ ] Update SSE handlers to use hook's `ingestEvent` (via `connectToExecutionStream`)
- [ ] Remove `stillConnectingBanner` state (use `watchdog.showStillConnecting`)
- [ ] Remove manual `streamStatus` management (use `state.streamStatus`)
- [ ] Update retry logic to use `actions.retryStream`
- [ ] Add black box export button in debug panel

## Testing

After integration:
1. Submit → should show "Handling..." immediately, never blank
2. Slow SSE → should show "Still connecting" banner after 1.5s
3. Offline → should show OFFLINE state with Retry button
4. Refresh mid-run → should reconstruct from snapshot
5. Double submit → second should be blocked by lock
