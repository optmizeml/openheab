# Performance Baseline

## Phase 1: Measurement Infrastructure

### Instrumentation Added

**File**: `lib/executeos/performance-instrumentation.ts`

Tracks for every conversation turn:
- `t_router_ms`: Router classification time
- `t_clarifier_ms`: Clarifier question generation time
- `t_memory_ms`: Memory retrieval time
- `t_planner_ms`: Plan generation time
- `t_verifier_ms`: Plan verification time
- `t_response_ms`: Response generation time
- `total_ms`: Total end-to-end latency
- `model_name`: Model used per call
- `cache_hit`: Flags for cache hits per stage
- `fastPathUsed`: Flags for fast path usage

### Dev Performance Panel

**File**: `app/dev/perf/page.tsx`
**Route**: `/dev/perf`

Shows:
- p50/p95 latency by mode (THINK/PREPARE/EXECUTE)
- Top 5 slowest traces with breakdown
- Cache hit rates
- Fast path usage statistics
- Average model calls per turn

**API**: `app/api/dev/perf/summary/route.ts`

### Integration Points

1. **Router** (`lib/executeos/router.ts`):
   - Records model call timing
   - Tracks model name and token estimates

2. **Conversation Handler** (`lib/executeos/conversation-handler.ts`):
   - Creates trace on turn start
   - Records timing for each stage
   - Records fast path usage
   - Records mode and domain

### Current State

**Note**: Baseline metrics will be collected after deployment. This document will be updated with:
- p50/p95 per stage
- Top 5 slowest traces
- Cache hit rates (after Phase 3)
- Fast path usage (after Phase 2)

### Next Steps

1. Deploy instrumentation
2. Collect baseline metrics over 24-48 hours
3. Update this document with actual p50/p95 values
4. Identify optimization targets

---

**Status**: ✅ Infrastructure Complete, Awaiting Baseline Data
