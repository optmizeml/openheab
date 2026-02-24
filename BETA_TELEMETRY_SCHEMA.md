# Beta Telemetry Schema
**Phase 2: Real user telemetry (privacy-safe)**

---

## Overview

Beta telemetry tracks user behavior patterns to understand:
- When users hesitate (approval/STOP/idle)
- How users interact with the system
- Retention patterns (day-2 return)
- Trust indicators (STOP ALL usage, resumed runs)

**All telemetry is privacy-safe:**
- User IDs are anonymized (first 8 + last 4 chars)
- No PII is stored
- Data is aggregated for analysis only

---

## Database Schema

### `beta_telemetry` Table

```sql
CREATE TABLE beta_telemetry (
  id UUID PRIMARY KEY,
  anonymized_user_id TEXT NOT NULL,  -- First 8 + last 4 chars
  goal_id UUID REFERENCES goals(id),
  run_id UUID REFERENCES execution_runs(id),
  
  -- Telemetry metrics
  time_to_first_hesitation_seconds INTEGER,
  time_between_user_messages_seconds INTEGER,
  stop_all_count INTEGER DEFAULT 0,
  resumed_runs_count INTEGER DEFAULT 0,
  repeated_instructions_count INTEGER DEFAULT 0,
  day_2_return BOOLEAN DEFAULT FALSE,
  responsibilities_delegated INTEGER DEFAULT 0,
  
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);
```

### `beta_interactions` Table

```sql
CREATE TABLE beta_interactions (
  id UUID PRIMARY KEY,
  anonymized_user_id TEXT NOT NULL,
  goal_id UUID REFERENCES goals(id),
  run_id UUID REFERENCES execution_runs(id),
  event_kind TEXT NOT NULL,
  message TEXT,
  created_at TIMESTAMPTZ NOT NULL
);
```

---

## Telemetry Metrics

### 1. Time to First Hesitation

**Definition**: Time from goal creation until first approval request, STOP ALL, or idle message.

**Tracked When**:
- `assisted_execute_ready` event (approval)
- `execution_paused` event (pause)
- Idle message shown (> 10 minutes)

**Usage**: Understand when users first need to intervene.

**Example**:
```typescript
await trackTimeToFirstHesitation(userId, goalId, runId, startTime, 'approval')
```

---

### 2. Time Between User Messages

**Definition**: Time between consecutive user messages in chat.

**Tracked When**: User sends a new message after previous message.

**Usage**: Understand engagement patterns and response times.

**Example**:
```typescript
await trackTimeBetweenMessages(userId, goalId, runId, lastMessageTime)
```

---

### 3. STOP ALL Count

**Definition**: Number of times user clicked "STOP ALL" for this goal/run.

**Tracked When**: User clicks "STOP ALL" button.

**Usage**: Understand trust issues or over-execution concerns.

**Example**:
```typescript
await incrementStopAllCount(userId, goalId, runId)
```

---

### 4. Resumed Runs Count

**Definition**: Number of times execution was resumed after being paused.

**Tracked When**: User approves a step or resumes execution.

**Usage**: Understand how often users need to intervene and continue.

**Example**:
```typescript
await incrementResumedRunsCount(userId, goalId, runId)
```

---

### 5. Repeated Instructions Count

**Definition**: Number of times user sent the same instruction multiple times.

**Tracked When**: Duplicate goal creation detected (same intent within 30 seconds).

**Usage**: Understand confusion or system not responding.

**Example**:
```typescript
await incrementRepeatedInstructionsCount(userId, goalId, runId)
```

---

### 6. Day-2 Return

**Definition**: Boolean indicating if user returned on day 2 (24-48 hours after first goal).

**Tracked When**: User creates a new goal between 24-48 hours after first goal.

**Usage**: Understand retention and engagement.

**Example**:
```typescript
const returned = await checkDay2Return(userId)
```

---

### 7. Responsibilities Delegated

**Definition**: Total number of goals/responsibilities created by user.

**Tracked When**: New goal is created.

**Usage**: Understand adoption and trust in delegation.

**Example**:
```typescript
await recordResponsibilitiesDelegated(userId, goalId, runId)
```

---

## Privacy & Anonymization

### User ID Anonymization

**Rule**: First 8 characters + "..." + last 4 characters

**Example**:
- Original: `abc12345-6789-0123-4567-890123456789`
- Anonymized: `abc12345...6789`

**Implementation**:
```typescript
function anonymizeUserId(userId: string): string {
  if (userId.length <= 12) {
    return userId.substring(0, 4) + '...' + userId.substring(userId.length - 2)
  }
  return userId.substring(0, 8) + '...' + userId.substring(userId.length - 4)
}
```

### Data Retention

- Telemetry data retained for beta period only
- Can be deleted after beta exit
- No PII stored
- Aggregated analysis only

---

## Integration Points

### 1. Goal Creation

```typescript
// In executeGoal()
await recordResponsibilitiesDelegated(userId, goalId, runId)
```

### 2. Approval Request

```typescript
// In executeGoalPipeline() when approval needed
await trackTimeToFirstHesitation(userId, goalId, runId, startTime, 'approval')
```

### 3. STOP ALL

```typescript
// In handleStopAll()
await incrementStopAllCount(userId, goalId, runId)
```

### 4. Resume Execution

```typescript
// In approve-step route
await incrementResumedRunsCount(userId, goalId, runId)
```

### 5. User Message

```typescript
// In chat interface when user sends message
await trackTimeBetweenMessages(userId, goalId, runId, lastMessageTime)
```

### 6. Day-2 Check

```typescript
// On app load or goal creation
await checkDay2Return(userId)
```

---

## Analysis Queries

### Average Time to First Hesitation

```sql
SELECT AVG(time_to_first_hesitation_seconds) as avg_seconds
FROM beta_telemetry
WHERE time_to_first_hesitation_seconds IS NOT NULL;
```

### Day-2 Return Rate

```sql
SELECT 
  COUNT(DISTINCT anonymized_user_id) as total_users,
  COUNT(DISTINCT CASE WHEN day_2_return THEN anonymized_user_id END) as returned_users,
  (COUNT(DISTINCT CASE WHEN day_2_return THEN anonymized_user_id END)::FLOAT / 
   COUNT(DISTINCT anonymized_user_id)::FLOAT * 100) as return_rate
FROM beta_telemetry;
```

### STOP ALL Usage

```sql
SELECT 
  anonymized_user_id,
  SUM(stop_all_count) as total_stops
FROM beta_telemetry
GROUP BY anonymized_user_id
ORDER BY total_stops DESC;
```

### Responsibilities Per User

```sql
SELECT 
  anonymized_user_id,
  MAX(responsibilities_delegated) as total_responsibilities
FROM beta_telemetry
GROUP BY anonymized_user_id
ORDER BY total_responsibilities DESC;
```

---

## Implementation Status

- [x] Database schema created
- [x] Anonymization function
- [x] Telemetry recording functions
- [ ] Integration with goal creation
- [ ] Integration with approval flow
- [ ] Integration with STOP ALL
- [ ] Integration with resume
- [ ] Integration with chat messages
- [ ] Day-2 return check

---

## Notes

- **DO NOT** surface telemetry to users
- **DO NOT** use telemetry for personalization
- **DO** use telemetry for product improvement only
- **DO** aggregate data before analysis
- **DO** respect user privacy

---

**Status**: ✅ **SCHEMA DEFINED**
