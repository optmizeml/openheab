# Reliability Policy

## Phase 6: Reliability Hardening

### Timeouts

**Strict timeouts for each stage**:

| Stage | Timeout | Rationale |
|-------|---------|-----------|
| Router | 10s | Fast classification, fail fast |
| Clarifier | 10s | Quick question generation |
| Memory | 5s | Deterministic retrieval |
| Planner | 30s | Complex planning may take time |
| Verifier | 10s | Fast validation |
| Response (THINK) | 30s | Content generation |
| Response (PREPARE) | 30s | Plan generation |
| Response (EXECUTE) | 60s | Complex execution planning |

**Implementation**: `withTimeout()` wrapper in `lib/executeos/reliability.ts`

### Retries

**Retry policy with exponential backoff + jitter**:

- **Max retries**: 1-2 (depending on stage)
- **Base delay**: 500ms
- **Max delay**: 2s
- **Jitter**: 30% of exponential delay

**Retryable errors**:
- `ECONNRESET`
- `ETIMEDOUT`
- `ENOTFOUND`
- `ECONNREFUSED`
- Messages containing "timeout" or "network"

**Implementation**: `withRetry()` wrapper in `lib/executeos/reliability.ts`

### Circuit Breaker

**Circuit breaker per service**:
- **Service**: `openai-router`, `openai-think`, `openai-planner`
- **Failure threshold**: 5 consecutive failures
- **Open duration**: 60 seconds
- **States**: `closed` → `open` → `half-open` → `closed`

**Behavior**:
- **Closed**: Normal operation
- **Open**: Fail fast, return safe fallback
- **Half-open**: Allow one request to test recovery

**Implementation**: `checkCircuitBreaker()`, `recordCircuitBreakerFailure()`, `recordCircuitBreakerSuccess()`

### Error Handling

**Critical Rule**: If router fails or model fails:
- ✅ DO NOT execute
- ✅ Return safe chat response
- ✅ Message: "I couldn't reach the engine. I can still write the script right now."

**Typed Error Codes**:
- `TIMEOUT`: Operation timed out
- `NETWORK`: Network error
- `RATE_LIMIT`: Rate limit exceeded
- `CIRCUIT_OPEN`: Circuit breaker open
- `UNKNOWN`: Unknown error

**User-Friendly Messages**:
- Timeout: "I couldn't reach the engine. I can still write the script right now."
- Network: "I couldn't reach the engine. I can still write the script right now."
- Rate limit: "I'm handling a lot right now. Give me a moment and try again."
- Circuit open: "I couldn't reach the engine. I can still write the script right now."

### Safe Fallback

**THINK Mode Fallback**:
```typescript
getSafeFallbackResponse(message)
// Returns: "I couldn't reach the engine, but I can still help. Here's what I would write for "{message}":\n\n[Content generation temporarily unavailable. Please try again in a moment.]"
```

**Router Fallback**:
```typescript
createDefaultRouterOutput(reason)
// Returns: THINK mode, pure_content, confidence 0.5
```

### Integration Points

1. **Router** (`lib/executeos/router.ts`):
   - Timeout: 10s
   - Retries: 2
   - Circuit breaker: `openai-router`
   - Fallback: Safe THINK mode

2. **Conversation Handler** (`lib/executeos/conversation-handler.ts`):
   - THINK content: Timeout 30s, Retries 1
   - Circuit breaker: `openai-think`
   - Fallback: Safe content message

3. **Planner** (future):
   - Timeout: 30s
   - Retries: 1
   - Circuit breaker: `openai-planner`
   - Fallback: Simple plan or error

### Guarantees

✅ **Never execute on failure**: All failures return safe THINK mode response  
✅ **No silent failures**: Always a user-facing message  
✅ **Fast failure**: Timeouts prevent hanging  
✅ **Automatic recovery**: Circuit breaker allows retry after cooldown  

---

**Status**: ✅ Implemented
