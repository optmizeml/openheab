# Polling Rework

## Phase 5: Stop Storming

### Problem

Current polling:
- Fixed 2s interval regardless of execution state
- No conditional requests (always sends full payload)
- Multiple pollers possible (re-render issues)
- No backoff on errors

### Solution

#### 1. Adaptive Polling Intervals

**Intervals based on execution state**:
- **1s**: While actively executing (first 15s)
- **3s**: During execution monitoring (next 60s)
- **10s**: When monitoring/idle
- **30s**: Background monitoring only

**Error backoff**:
- Double interval on error (max 30s)
- Reset on success

#### 2. ETag / Conditional Requests

**Implementation**:
- Server generates ETag from event IDs + timestamps
- Client sends `If-None-Match` header
- Server returns `304 Not Modified` if no changes
- Avoids sending full payload when nothing changed

**File**: `app/api/goals/[goalId]/events/route.ts`
- Generates MD5 hash of event IDs + timestamps
- Returns ETag header
- Client caches ETag for next request

#### 3. Single Poller Guarantee

**Implementation**:
- Uses `setTimeout` with recursive calls instead of `setInterval`
- Clears timeout on unmount
- Prevents duplicate pollers on re-render

**File**: `components/executeos/chat-interface.tsx`
- Single `useEffect` with cleanup
- Recursive `poll()` function with adaptive intervals

#### 4. Execution State Detection

**Active Execution**:
- Detected by presence of running/pending goals
- Tracks execution start time
- Adjusts interval based on time since start

**Idle State**:
- No active goals
- Switches to 30s background monitoring

### Network Request Reduction

**Before**:
- 2s fixed interval = 30 requests/minute
- Full payload every time
- No error handling

**After**:
- Adaptive: 1-30s interval = 2-60 requests/minute
- Conditional requests: ~50% reduction (304 responses)
- Error backoff prevents storming

**Expected Reduction**: 40-60% fewer requests

### Implementation

**Client**: `components/executeos/chat-interface.tsx`
- Adaptive polling logic
- ETag handling
- Single poller guarantee

**Server**: `app/api/goals/[goalId]/events/route.ts`
- ETag generation
- 304 Not Modified responses

### Metrics to Track

- Poll requests per minute
- 304 responses (cache hits)
- Average poll interval
- Error rate and backoff frequency

---

**Status**: ✅ Implemented
