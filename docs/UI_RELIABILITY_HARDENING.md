# UI Reliability Hardening — Zero Blank States

## Overview

This document describes the UI reliability hardening pass that makes it impossible for the UI to appear blank, paused, or ambiguous under any conditions including:
- slow SSE
- reconnect loops
- out-of-order events
- refresh mid-run
- double submit
- retry/deny/approve flows
- server restart

## Architecture

### 1. Single State Source of Truth: `ExecutionUIModel`

**File:** `lib/executeos/ui-model.ts`

The `ExecutionUIModel` is the single derived view state that replaces the previous `deriveUiState` function.

**Inputs:**
- `intentReceipt` (local)
- `submissionClock` (timestamps)
- `streamStatus`
- `events[]` (from event-store, sorted and deduplicated)
- `serverSnapshot` (periodic GET /api/goals/[id]/active-run)
- `connectionState` (ok/degraded/recovery)

**Output:**
- `ui.status` (IDLE | PLANNING | EXECUTING | VERIFYING | NEEDS_YOU | APPROVAL_REQUIRED | CLARIFY_INTENT | COMPLETED | ERROR | OFFLINE | RECOVERING)
- `ui.title`, `ui.subtitle`
- `ui.primaryAction`, `ui.secondaryAction`
- `ui.progress` (0..1 optional)
- `ui.anchor` (string key used by renderer)
- `ui.debug` (dev only)

**Rules:**
- Never returns null
- Never returns IDLE if there is any in-flight submission OR any "active" serverSnapshot
- Derivation is deterministic and stable across refresh

### 2. Event Store: Canonical Event Storage

**File:** `lib/executeos/event-store.ts`

The event store provides:
- **Ordering:** Stable sort by `(createdAt, eventId)` not arrival order
- **Deduplication:** Ignores duplicate eventIds
- **Terminal event protection:** If late event is older than last terminal event, store but do NOT roll state backward

**Key Functions:**
- `createEventStore()` - Create new store
- `addEvents(store, events)` - Add events with dedup and sorting
- `getLatestTerminalEvent(store)` - Get latest terminal event
- `hasActiveExecution(store)` - Check if execution is active
- `getActiveRunId(store)` / `getActiveGoalId(store)` - Get active IDs

### 3. Submission Lock: Anti Double-Submit

**File:** `lib/executeos/submission-lock.ts`

Prevents double-submit and manages submission lifecycle:

- When submit starts: `lockSubmission()` sets `submitLock = true`, stores `submissionId = uuid`, stores `submittedAt = now`
- Unlock only when:
  - first execution event arrives OR
  - 15s timeout triggers recovery UI OR
  - user cancels

Retries must reuse the same `submissionId` until a runId exists.

### 4. Server Snapshot: Safety Net

**File:** `lib/executeos/server-snapshot.ts`

Polls server for latest run/task state as safety net:

**Polling triggers:**
- `submitLock true` AND no events for >2s OR
- `streamStatus offline/reconnecting`

**Functions:**
- `fetchServerSnapshot(goalId, runId)` - Fetch from `/api/goals/[id]/active-run`
- `snapshotToEvents(snapshot)` - Convert snapshot to synthetic events (tagged `source="snapshot"`)

Synthetic events pass through the same event-store and UI model.

### 5. Rendering Invariants: StateShell

**File:** `components/executeos/state-shell.tsx`

Consistent layout skeleton that ensures no null branches:

- Fixed container
- Top banner area
- Body area (status-specific content)
- Action area
- Debug area (dev only)

All states render inside StateShell. Never returns null.

### 6. Watchdog Consolidation: UI Controller

**File:** `lib/executeos/ui-controller.ts`

All timing watchdog logic consolidated in one place:

- Silence windows (1.5s, 5s, 15s)
- Heartbeat missing detection
- Reconnect decisions

UI components must not implement independent watchdog timers. One controller = one behavior.

**Function:** `calculateWatchdogState(input)` - Returns watchdog state from inputs

### 7. Contract Tests

**Files:**
- `lib/executeos/ui-model.test.ts` - UI model contract tests
- `components/executeos/state-shell.test.tsx` - Rendering invariant tests

**Test Scenarios:**
- A) submit → no events 3s → ui.status must be PLANNING (not IDLE)
- B) submit → stream offline → ui.status OFFLINE with retry action
- C) out-of-order event arrives late → UI does not regress to earlier status
- D) terminal event then late non-terminal event → UI remains terminal
- E) refresh mid-run with snapshot only → UI reconstructs to EXECUTING
- F) double submit attempt → second is blocked by submitLock
- G) needs_you → approve/deny/resume transitions show correct anchors
- H) recovery state after 15s with no events includes Cancel + Retry

### 8. Black Box Recorder

**File:** `lib/executeos/black-box-recorder.ts`

Dev-only export of events, snapshot, and UI model for debugging:

- `createBlackBoxRecord(...)` - Create record from current state
- `downloadBlackBoxRecord(record)` - Download as JSON file

**Exports:**
- eventsSorted JSON
- serverSnapshot
- uiModel
- timestamps
- metadata (userAgent, url, viewport)

No prod exposure.

## Integration Guide

### Step 1: Update Reducer to Use Event Store

The reducer should use `addEvents()` from event-store instead of raw array append:

```typescript
import { addEvents } from '@/lib/executeos/event-store'

case 'append_events':
  if (event.data?.events?.length) {
    const normalizedEvents = event.data.events.map(e => normalizeEvent(...))
    next.eventStore = addEvents(state.eventStore, normalizedEvents)
    next.lastEventAt = Date.now()
  }
  break
```

### Step 2: Replace deriveUiState with deriveUIModel

In `chat-interface.tsx`:

```typescript
import { deriveUIModel } from '@/lib/executeos/ui-model'
import { createSubmissionLock, lockSubmission } from '@/lib/executeos/submission-lock'
import { calculateWatchdogState } from '@/lib/executeos/ui-controller'

// Replace deriveUiState usage:
const uiModel = deriveUIModel({
  intentReceipt: ui.intentReceipt,
  submissionClock: { submittedAt: ui.submittedAt, lastEventAt: ui.lastEventAt, now: Date.now() },
  streamStatus: ui.streamStatus,
  eventStore: ui.eventStore, // Use event store instead of raw events
  serverSnapshot: serverSnapshot, // From polling
  connectionState: ui.connectionState,
  preference: executionMode,
  intentEnvelope: ui.intentEnvelope,
  missedHeartbeats: ui.missedHeartbeats,
})
```

### Step 3: Use StateShell Instead of OsPanel

Replace `<OsPanel>` with `<StateShell>`:

```typescript
import { StateShell } from './state-shell'

<StateShell
  uiModel={uiModel}
  onApprove={handleApprove}
  onContinue={handleContinue}
  onClarify={handleClarify}
  onStop={handleStop}
  onRetryStream={handleRetryStream}
  onEditRequest={handleEditRequest}
  showDebug={debugMode}
/>
```

### Step 4: Add Submission Lock

On submit:

```typescript
import { lockSubmission } from '@/lib/executeos/submission-lock'

const handleSubmit = () => {
  if (isLocked(submissionLock)) {
    // Prevent double-submit
    return
  }
  
  const newLock = lockSubmission(submissionLock)
  dispatch({ kind: 'set_submission_lock', data: newLock })
  // ... rest of submit logic
}
```

### Step 5: Add Server Snapshot Polling

```typescript
import { fetchServerSnapshot, snapshotToEvents } from '@/lib/executeos/server-snapshot'

useEffect(() => {
  if (!shouldPollSnapshot(submissionLock, streamStatus, eventsCount)) {
    return
  }

  const poll = async () => {
    const snapshot = await fetchServerSnapshot(goalId, runId)
    if (snapshot) {
      const syntheticEvents = snapshotToEvents(snapshot)
      dispatch({ kind: 'append_events', data: { events: syntheticEvents } })
      dispatch({ kind: 'set_server_snapshot', data: snapshot })
    }
  }

  const interval = setInterval(poll, 2000) // Poll every 2s
  return () => clearInterval(interval)
}, [submissionLock.locked, streamStatus, eventsCount, goalId, runId])
```

### Step 6: Use Watchdog Controller

Replace individual watchdogs with:

```typescript
import { calculateWatchdogState } from '@/lib/executeos/ui-controller'

const watchdogState = calculateWatchdogState({
  submissionClock: { submittedAt: ui.submittedAt, lastEventAt: ui.lastEventAt, now: Date.now() },
  submissionLock,
  lastHeartbeatAt: ui.lastHeartbeatAt,
  missedHeartbeats: ui.missedHeartbeats,
  streamStatus: ui.streamStatus,
  eventsCount: ui.eventStore.eventsSorted.length,
  now: Date.now(),
})

// Use watchdogState.connectionState, watchdogState.shouldReconnect, etc.
```

## Definition of Done

✅ There is no render path that returns null during any active operation.
✅ UI never shows IDLE after user clicks submit until a terminal state OR cancel.
✅ Out-of-order events cannot regress UI.
✅ Refresh mid-run reconstructs correctly.
✅ All tests pass.

## Testing

Run the contract tests:

```bash
npm run test lib/executeos/ui-model.test.ts
npm run test components/executeos/state-shell.test.tsx
```

## Debugging

Use the black box recorder in dev mode:

```typescript
import { createBlackBoxRecord, downloadBlackBoxRecord } from '@/lib/executeos/black-box-recorder'

const record = createBlackBoxRecord(eventStore, serverSnapshot, uiModel, submissionLock, submissionClock)
downloadBlackBoxRecord(record)
```

This downloads a JSON file with all state for debugging.
