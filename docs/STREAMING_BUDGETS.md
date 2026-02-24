# Streaming Performance Budgets

## Overview

Streaming must feel faster than ChatGPT. Performance budgets ensure we meet speed targets.

## Performance Targets

### THINK Mode
- **First visible response**: < 200ms (status message)
- **First token**: < 400ms (content starts streaming)
- **Streaming start**: < 300ms
- **Total latency**: < 2000ms
- **Max model calls**: 1 (unless low confidence)

### PREPARE Mode
- **First visible response**: < 200ms (status message)
- **First plan step**: < 500ms
- **Step updates**: < 250ms after event
- **Streaming start**: < 400ms
- **Total latency**: < 3000ms
- **Max model calls**: 1 (unless plan verification fails)

### EXECUTE Mode
- **First visible response**: < 200ms (status message)
- **First plan step**: < 500ms
- **Step updates**: < 250ms after event
- **Streaming start**: < 500ms
- **Total latency**: < 5000ms
- **Max model calls**: 2 (plan + execution, can parallelize)

## Implementation

### Performance Tracker

```typescript
import { streamingTracker } from '@/lib/executeos/streaming/performance-budgets'

// Start tracking
streamingTracker.start(requestId, 'THINK')

// Record milestones
streamingTracker.recordFirstResponse(requestId)
streamingTracker.recordFirstToken(requestId)
streamingTracker.recordStreamingStart(requestId)
streamingTracker.recordModelCall(requestId)
streamingTracker.recordStepUpdate(requestId)

// Check budget
const { withinBudget, violations } = streamingTracker.checkBudget(requestId)
if (!withinBudget) {
  console.warn('Performance budget violations:', violations)
}

// Finish
const metrics = streamingTracker.finish(requestId)
```

### SSE Streaming

SSE streams events in real-time:
- `status` - Status messages ("I'm on it", "Planning...")
- `content_chunk` - THINK mode content chunks
- `plan_step` - PREPARE mode plan steps
- `execution_event` - EXECUTE mode step updates
- `complete` - Stream completion

### Performance Monitoring

Track metrics:
- Request ID
- Mode (THINK/PREPARE/EXECUTE)
- Start time
- First response time
- First token time
- Streaming start time
- Model calls count
- Step updates count
- Total latency

## Integration Points

- **Conversation Handler**: Uses streaming for all modes
- **Execution Engine**: Streams execution events via SSE
- **Chat Interface**: Connects to SSE streams
- **Performance Tracker**: Monitors budgets

## Optimization Strategies

1. **Immediate Status**: Send "I'm on it" within 150ms
2. **Parallel Processing**: Execute steps in parallel where safe
3. **Caching**: Cache router outputs and plans
4. **Streaming**: Stream content as it's generated
5. **SSE**: Use SSE instead of polling for real-time updates

## Monitoring

Performance budgets are checked:
- After first response
- After first token
- After streaming starts
- After completion

Violations are logged but don't block execution (monitoring only).
