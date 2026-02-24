# Response Quality Gate

## Overview

Ensures response correctness before sending to user through deterministic checks, optional critic pass, and auto-revision.

## Implementation

**File**: `lib/executeos/response-quality-gate.ts`

**Key Function**: `checkResponseQuality()`

## Deterministic Checks

### 1. Completeness
- Response must be at least 50 characters
- Penalty: -0.3 confidence if too short

### 2. Relevance
- Calculates keyword overlap between intent and response
- Penalty: -0.2 confidence if relevance < 0.3

### 3. Mode Compliance
- THINK/PREPARE modes must not contain execution language
- Execution keywords detected: "send email", "schedule", "book", "create event", "submit", "apply", "connect", "integrate", "execute", "run"
- Penalty: -0.5 confidence per violation

### 4. No Vague Refusals
- Detects phrases like "can't do that", "unable to", "not possible", "cannot help", "sorry, but"
- Penalty: -0.4 confidence per violation

### 5. THINK Mode Specific
- Must not reference steps/planning ("step 1", "plan", "break down", "first,", "then,", "next,")
- Penalty: -0.2 confidence per violation

## Optional Critic Pass

**Trigger**: Only when confidence < 0.7 or issues detected

**Process**:
1. LLM-based critique using GPT-4o-mini
2. Checks: completeness, relevance, mode compliance, clarity, no vague refusals
3. Returns: passed status, issues list, confidence score

## Auto-Revision

**Trigger**: When critic pass fails

**Process**:
1. LLM-based revision using GPT-4o-mini
2. Fixes all identified issues
3. Re-checks revised content
4. Returns revised content if quality improved

## Integration

Called in `conversation-handler.ts` for THINK mode responses:
```typescript
const qualityCheck = await checkResponseQuality(content, 'THINK', routerOutput, message)
if (!qualityCheck.passed && qualityCheck.revisedContent) {
  content = qualityCheck.revisedContent
}
```

## Tests

**Test Cases**:
- TJR sales script generation
- Common content requests
- Mode compliance violations
- Vague refusal detection

---

**Status**: ✅ Implemented
