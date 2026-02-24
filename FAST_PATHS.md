# Fast Paths - Reduce LLM Calls Per Turn

## Phase 2: Fast Path Rules

### A) THINK Mode Fast Path

**Condition**: `router.mode == THINK && router.confidence.mode >= 0.9`

**Actions**:
- ✅ SKIP planner
- ✅ SKIP plan verifier
- ✅ SKIP execution queue creation
- ✅ Respond immediately (streamed in Phase 4)

**LLM Calls**: 1 (router) + 1 (content generation) = **2 total**

**Target**: <= 1 LLM call for THINK (after caching in Phase 3)

**Implementation**: 
- `lib/executeos/engine.ts`: Checks confidence >= 0.9, records fast path
- `lib/executeos/mode-handlers.ts`: `handleThink()` already skips planner/verifier

### B) PREPARE Mode Fast Path

**Condition**: `router.mode == PREPARE && router.confidence.mode >= 0.9`

**Actions**:
- ✅ Generate plan/assets in a single model call
- ✅ SKIP multi-step planning + verifier unless risk flagged

**LLM Calls**: 1 (router) + 1 (plan generation) = **2 total**

**Target**: <= 1-2 LLM calls for PREPARE

**Implementation**:
- `lib/executeos/engine.ts`: Checks confidence >= 0.9, records fast path
- `lib/executeos/mode-handlers.ts`: `handlePrepare()` uses single planner call

### C) Clarifier Optimization

**Condition**: Only run clarifier if:
- `confidence < 0.85` OR
- Missing critical inputs OR
- Ambiguous phrases detected

**Current**: Clarifier runs when `requiresClarification === true`

**LLM Calls**: 0 (if skipped) or 1 (if needed)

**Implementation**:
- `lib/executeos/router.ts`: Already implements confidence threshold (0.85 for general, 0.95 for EXECUTE)
- `detectAmbiguousPhrases()`: Detects ambiguous language

### D) Memory Retrieval Optimization

**Current**: Memory retrieval may call LLM for selection

**Target**: 
- Do NOT call LLM for memory selection
- Use deterministic policy + embeddings if available
- Cache memory snippet per domain

**LLM Calls**: 0 (deterministic retrieval)

**Implementation**:
- `lib/executeos/memory-policy.ts`: Use deterministic retrieval (no LLM)
- Cache memory per domain (Phase 3)

### E) EXECUTE Mode

**No Fast Path**: EXECUTE mode always uses planner + verifier for safety

**LLM Calls**: 1 (router) + 1 (planner) + 1 (verifier if needed) = **2-3 total**

**Target**: Only EXECUTE may use planner/verifier

## Summary

| Mode | Fast Path | LLM Calls (Current) | LLM Calls (Target) |
|------|-----------|---------------------|-------------------|
| THINK (high conf) | ✅ Skip planner/verifier | 2 | 1 (with cache) |
| THINK (low conf) | ❌ Full path | 2 | 1 (with cache) |
| PREPARE (high conf) | ✅ Single plan call | 2 | 1-2 |
| PREPARE (low conf) | ❌ Full path | 2-3 | 1-2 |
| EXECUTE | ❌ Always full path | 2-3 | 2-3 |

## Fast Path Detection

Fast paths are recorded in performance traces:
- `fastPathUsed.router`: Router used fast path logic
- `fastPathUsed.skipPlanner`: Planner was skipped
- `fastPathUsed.skipVerifier`: Verifier was skipped

## Metrics

Track:
- Fast path usage rate (% of requests using fast path)
- LLM calls per turn (should decrease with fast paths)
- Latency reduction from fast paths

---

**Status**: ✅ Implemented
