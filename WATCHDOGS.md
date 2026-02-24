# Self-Healing Watchdogs

## Overview

Automated detection and recovery of stuck runs.

## Implementation

**File**: `lib/executeos/watchdogs.ts`

### Features

1. **Stuck Run Detection**
   - Detects runs with no events for N minutes (default: 5)
   - Checks last event timestamp
   - Identifies stuck steps

2. **Recovery Actions**
   - **Retry**: Safe, idempotent steps
   - **Pause**: Risky steps requiring clarification
   - **Escalate**: Unknown states requiring user intervention

3. **Auto-Recovery**
   - Retries safe steps automatically
   - Pauses risky steps with user notification
   - Escalates when intervention needed

4. **Recovery Reports**
   - What happened
   - What was retried
   - What needs user attention

## Detection

### Stuck Run Criteria

- Run status: `running`
- Last event: > 5 minutes ago (configurable)
- Steps: `pending` or `running` status

### Detection Logic

```typescript
const stuckRuns = await detectStuckRuns(5) // 5 minute threshold
```

## Recovery Actions

### Retry (Safe)

**When**:
- Step is idempotent
- Step status is `pending`
- Capability is non-risky

**Action**:
- Reset step to `pending`
- Increment retry count
- Let execution engine retry

### Pause (Risky)

**When**:
- Step status is `running`
- Capability is risky (email.send, browser.submit, etc.)
- Step has been stuck

**Action**:
- Mark step as `paused`
- Emit `execution_paused` event
- Ask user for clarification

### Escalate (Unknown)

**When**:
- Step in unknown state
- Cannot determine safety
- Recovery unclear

**Action**:
- Emit `recovery_escalation` event
- Notify user
- Wait for user intervention

## Risky Capabilities

These capabilities are considered risky and will be paused, not auto-retried:

- `email.send`
- `browser.submit`
- `webhook.send`
- `calendar.create`
- `messaging.send`

## Recovery Report

### Format

```
Run Recovery Report

Run ID: run_123
Stuck for: 7 minutes

Actions Taken:
✅ Retried step step_1: Idempotent step stuck, safe to retry
⏸️  Paused step step_2: Risky step stuck, requires clarification
🚨 Escalated step step_3: Step in unknown state, requires user intervention

✅ Retried 1 safe step(s)
⏸️  Paused 1 risky step(s)
🚨 Escalated 1 step(s) to user

⚠️  User intervention required for escalated steps.
```

## Cron Job

**Endpoint**: `/api/cron/watchdog`

**Schedule**: Every 5 minutes

**Logic**:
1. Detect stuck runs
2. Generate recovery actions
3. Execute recovery
4. Generate reports
5. Notify users

## User Experience

### When Step is Retried

```
[System automatically retries]
No user notification needed (safe retry)
```

### When Step is Paused

```
⏸️  Execution Paused

Step "Send email" has been paused due to timeout.

Please review and approve to continue.
```

### When Escalation Occurs

```
🚨 Run Recovery Required

Your run appears stuck. I've attempted recovery but need your help.

[Recovery Report]

Please review and take action.
```

## Database Schema

### recovery_reports

```sql
CREATE TABLE recovery_reports (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  report TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Integration

### In Cron Job

```typescript
// app/api/cron/watchdog/route.ts
import { runWatchdog } from '@/lib/executeos/watchdogs'

export async function GET() {
  const result = await runWatchdog()
  return NextResponse.json(result)
}
```

## Status

✅ **Complete**: Self-Healing Watchdogs
- Stuck run detection
- Recovery action generation
- Auto-retry for safe steps
- Pause for risky steps
- Escalation for unknown states
- Recovery reports

---

**Files**:
- `lib/executeos/watchdogs.ts`
- `app/api/cron/watchdog/route.ts` (update existing)
