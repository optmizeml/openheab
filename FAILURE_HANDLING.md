# Failure Handling Specification

## Failure Rules

### Rule: FALL BACK TO THINK

If ANY internal system fails:
- Router failure
- Model timeout
- Cache miss
- Planner error
- Verifier error

Then:
- ✅ FALL BACK TO THINK
- ✅ Produce a helpful chat response
- ✅ NEVER execute
- ✅ NEVER expose internal errors
- ✅ NEVER say "something went wrong" without help

## Implementation

### Reliability Layer

**File**: `lib/executeos/reliability.ts`

**Functions**:
- `getSafeFallbackResponse(message)`: Returns helpful THINK response
- `getUserFriendlyError(error)`: Converts errors to helpful messages
- `withTimeout()`: Prevents hanging
- `withRetry()`: Handles transient failures
- Circuit breakers: Prevent cascading failures

### Safe Fallback Response

```typescript
getSafeFallbackResponse(message: string): string
```

**Output**: 
```
I couldn't reach the engine, but I can still help. Here's what I would write for "{message}":

[Content generation temporarily unavailable. Please try again in a moment.]
```

### User-Friendly Error Messages

**Timeouts**:
- "I couldn't reach the engine. I can still write the script right now."

**Network Errors**:
- "I couldn't reach the engine. I can still write the script right now."

**Rate Limits**:
- "I'm handling a lot right now. Give me a moment and try again."

**Generic Errors**:
- "I couldn't reach the engine. I can still write the script right now."

## Failure Scenarios

### Router Failure

**Scenario**: Router throws error or times out

**Handling**:
1. Catch error
2. Return default classification (THINK mode)
3. Provide safe fallback response
4. NEVER execute

**Code**: `lib/executeos/universal-classifier.ts` → `createDefaultClassification()`

### Model Timeout

**Scenario**: LLM call times out (> 30s)

**Handling**:
1. Timeout wrapper catches it
2. Circuit breaker records failure
3. Return safe fallback response
4. NEVER execute

**Code**: `lib/executeos/reliability.ts` → `withTimeout()`

### Cache Failure

**Scenario**: Cache lookup fails

**Handling**:
1. Continue without cache
2. No error to user
3. Cache is optimization, not requirement
4. Continue normal flow

**Code**: `lib/executeos/cache.ts` → Falls back to memory cache

### Planner Error

**Scenario**: Planner fails to generate plan

**Handling**:
1. Catch error
2. Return safe fallback response
3. NEVER execute
4. NEVER expose planner error

**Code**: `lib/executeos/conversation-handler.ts` → Try/catch around planner

### Verifier Error

**Scenario**: Plan verifier fails

**Handling**:
1. Catch error
2. Return safe fallback response
3. NEVER execute
4. NEVER expose verifier error

**Code**: `lib/executeos/plan-verifier.ts` → Try/catch around verification

## Circuit Breakers

### Purpose

Prevent cascading failures when a service is down.

### Implementation

**Services**:
- `openai-router`: Router classification
- `openai-think`: THINK content generation
- `openai-planner`: Plan generation

**States**:
- `closed`: Normal operation
- `open`: Fail fast, return safe fallback
- `half-open`: Test recovery

**Threshold**: 5 consecutive failures → open for 60s

## Error Propagation

### Never Expose

- Internal error messages
- Stack traces
- System details
- Technical jargon

### Always Provide

- Helpful message
- Next step
- Safe fallback
- Calm tone

## Testing

**File**: `tests/trust/failure-modes.test.ts`

**Tests**:
- Router failure → THINK fallback
- Model timeout → THINK fallback
- Cache failure → Continue without cache
- Planner failure → THINK fallback
- Verifier failure → THINK fallback

**Assertions**:
- Mode is THINK (never EXECUTE)
- Response is helpful
- No internal errors exposed

---

**Status**: ✅ Implemented
