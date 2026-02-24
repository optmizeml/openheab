# Follow-Through Loop

## Overview

No abandoned tasks. System checks back on user-verifiable and third-party-verifiable tasks to ensure completion.

## Rules

### When Follow-Through Triggers

- Only for `user_verifiable` or `third_party_verifiable` completion methods
- Not for `self_verifiable` or `system_verifiable` (system already knows)

### Frequency

- Max 1 follow-through per task per day
- Configurable hours until first check (default: 24 hours)
- Off by default in demo, on in production

### User Responses

When follow-through ping is sent, user can:
- **"Yes, done"** → Mark outcome contract as satisfied
- **"Not yet"** → Schedule another check later
- **"Change approach"** → System can offer alternative solution

## Implementation

**File**: `lib/executeos/follow-through.ts`

**Key Functions**:
- `scheduleFollowThrough()`: Schedule check for user/third-party verifiable tasks
- `checkFollowThrough()`: Check if follow-through is needed
- `recordFollowThroughResponse()`: Record user response
- `processPendingFollowThroughs()`: Process all pending checks (cron job)

**Integration**:
- Called in `conversation-handler.ts` after outcome contract generation
- Stored in execution run metadata
- Processed via scheduled job (cron or similar)

## Message Format

```
Did this get done? "[outcome goal]"

You can:
• Tap "Yes, done" if completed
• Tap "Not yet" if still working on it
• Tap "Change approach" if you need a different solution
```

## Storage

Follow-through data stored in execution run metadata:
```json
{
  "followThrough": {
    "scheduled": true,
    "nextCheck": "2024-01-02T12:00:00Z",
    "completionMethod": "user_verifiable",
    "lastCheck": "2024-01-01T12:00:00Z",
    "status": "pending" | "completed" | "not_yet" | "change_approach",
    "userResponse": "2024-01-01T12:30:00Z"
  }
}
```

---

**Status**: ✅ Implemented
