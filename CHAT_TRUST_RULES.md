# Chat Trust Rules - Phase 2

## Message Generation & Deduplication

### Event-to-Message Conversion

**Rules**:
1. Each event gets a stable message ID: `event_${event.id || Date.now()}`
2. Events are deduplicated by:
   - Event ID (primary)
   - Content + timestamp within 5 seconds (secondary)
3. Messages are ordered by timestamp (oldest first)
4. Keep last 100 messages in memory

**Event Types**:
- `intent_received` → `confirmation`: "Got it. I'll handle: ..."
- `plan_generated` → `progress`: "I've created a plan with N steps. Starting now."
- `plan_step_completed` → `progress`: "✓ [description]"
- `execution_paused` → `pause`: "I need your help: [userActionRequired]"
- `assisted_execute_ready` → `pause`: "I need your approval before I continue."
- `deliverable_created` → `receipt`: "Created: [title]"
- `execution_completed` → `receipt`: "Done. N steps completed."
- `result` (with "sent"/"received"/"booked") → `receipt`: [message]
- `error`/`warning`/`upgrade_required` → `system`: [message]

### Deduplication Logic

```typescript
const addMessage = (message: ChatMessage) => {
  setMessages(prev => {
    // Avoid duplicates by ID
    if (prev.some(m => m.id === message.id)) {
      return prev
    }
    // Also avoid duplicates by content + timestamp (within 5 seconds)
    const recentDuplicate = prev.find(m => 
      m.content === message.content &&
      m.type === message.type &&
      Math.abs(new Date(m.timestamp).getTime() - new Date(message.timestamp).getTime()) < 5000
    )
    if (recentDuplicate) {
      return prev
    }
    // Keep last 100 messages
    return [...prev, message].slice(-100)
  })
}
```

### Polling Logic

**Frequency**: Every 2 seconds

**Process**:
1. Fetch active goals (status: running, pending)
2. For each goal, fetch events since last message timestamp
3. Process events in order (oldest first)
4. Convert to chat messages
5. Deduplicate using event IDs
6. Add to message list

**Event ID Tracking**:
- Use `processedEventIds` Set to track processed events
- Event ID format: `event.id || ${goalId}_${event.ts}`
- Prevents reprocessing same event

---

## "Never Idle" Without Spam

### Heartbeat Rules

**Conditions**:
1. No active goals
2. No blocked messages (type: 'pause')
3. No meaningful update for 90 seconds

**Message Format**:
```
"Monitoring (last checked 12:41)"
```

**Implementation**:
```typescript
if (activeGoalIds.length === 0 && !hasBlockedMessage) {
  const timeSinceLastUpdate = now - lastMeaningfulUpdate
  if (timeSinceLastUpdate > 90000 && (!lastHeartbeat || timeSinceLastHeartbeat > 90000)) {
    // Send heartbeat with timestamp
  }
}
```

**Blocked State**:
- If blocked message exists, do NOT send heartbeat
- Blocked message is the signal that system needs attention
- User should see blocked message, not heartbeat

---

## Deterministic Resume

### Resume Flow

1. **User Approves**:
   - Drawer `onAction('approve')` called
   - Immediately post: "Resuming now."
   - Call `/api/goals/[id]/approve-step`
   - Call `/api/goals/[id]/resume`
   - Poll for `execution_resumed` event

2. **Integration Connected**:
   - User connects integration
   - System detects connection
   - Automatically resume goal
   - Post: "Resuming now."

3. **Idempotency**:
   - Resume API checks if goal is already running
   - If running, return success (idempotent)
   - No duplicate resume events

### Next Action Preview

- Drawer shows "What I'm doing" and "What's next"
- After approval, drawer updates to show next step
- Clear CTA for each action

---

## STOP ALL Correctness

### Implementation

1. **API**: `/api/execution/global-kill`
   - Fetches all running/pending goals
   - Updates each to `status: 'paused'`
   - Updates run to `status: 'paused'`
   - Emits `execution_paused` event for each

2. **Engine Check**:
   - Before each step execution, check goal status
   - If `status === 'paused'`, emit pause event and break
   - Prevents any execution after STOP ALL

3. **Persistence**:
   - Status stored in database
   - Persists across reload
   - No executor can continue if paused

4. **Chat Message**:
   ```
   "Stopped all execution. Nothing will run until you resume. (N goals paused)"
   ```

### Verification

- ✅ All goals paused immediately
- ✅ Status persists in DB
- ✅ Engine respects pause before each step
- ✅ Chat confirms with count
- ✅ No further execution until resume

---

## Message Ordering

**Rule**: Messages must appear in chronological order

**Implementation**:
- Events fetched with `order('ts', { ascending: false })`
- Reversed to show oldest first
- New events appended to end
- Scroll to bottom on new message

**Edge Cases**:
- Delayed events: Use `since` parameter to fetch only new events
- Out-of-order events: Sort by timestamp before displaying
- Duplicate events: Deduplicate by event ID

---

## Error Handling

**Client Errors**:
- Captured in `DiagnosticsDrawer`
- Stored in localStorage
- Included in debug bundle

**API Errors**:
- Show user-friendly message
- Include request ID if available
- Log to console for debugging

**Silent Failures**:
- Never fail silently
- Always emit event or show message
- If execution fails, show error message in chat

---

## Summary

**Key Principles**:
1. **Stable IDs**: Every message has a unique, stable ID
2. **Deduplication**: Prevent duplicate messages by ID and content
3. **Ordering**: Messages always in chronological order
4. **No Spam**: Heartbeat only when truly idle (90s, no blocked)
5. **Immediate Feedback**: Resume messages posted immediately
6. **Deterministic**: STOP ALL always works, persists, prevents execution
7. **Never Silent**: Always show progress or error
