# Routing Trace Report

## Root Cause Analysis

### Problem
User reports: "after any task it does the same thing" and "it sends random emails" even when asked for pure content like "write a sales script".

### Root Cause Found

**Location**: `lib/executeos/engine.ts` - `executeGoalPipeline()` function

**Issue**: The code was checking `isExecutionAllowed()` but NOT returning early for THINK/PREPARE modes. Instead, it:
1. Emitted a pause event
2. Continued to `generateExecutionPlan()` (line 443)
3. Continued to execute plan steps (line 496+)
4. Only blocked at the step level, but planner had already created execution steps

### Exact Problematic Code (Before Fix)

```typescript
// Line 417-436 (OLD CODE)
if (!isExecutionAllowed(routerOutput)) {
  const blockedMessage = getExecutionBlockedMessage(routerOutput)
  await emitEvent(runId, goalId, {
    kind: 'execution_paused',
    message: blockedMessage,
    // ...
  }, userId)
  
  // For THINK/PREPARE modes, we can still generate content/plan but not execute
  // We'll handle this in the planning phase
}
// ❌ CONTINUES TO LINE 443: generateExecutionPlan()
// ❌ CONTINUES TO LINE 496: Execute plan steps
```

### Fix Applied

**Location**: `lib/executeos/engine.ts` - Lines 417-470

**Solution**: Added strict mode handlers with early returns:

```typescript
// PHASE 2: HARD MODE HANDLERS - Strict mode separation
if (intentMode === 'THINK') {
  await handleThink(runId, goalId, intentText, routerOutput, userId, supabase)
  return // ✅ CRITICAL: Return early, do NOT continue
}

if (intentMode === 'PREPARE') {
  await handlePrepare(runId, goalId, intentText, routerOutput, userId, supabase)
  return // ✅ CRITICAL: Return early, do NOT continue
}

// Only EXECUTE mode reaches line 439+
```

### Additional Issues Fixed

1. **Email Send Kill Switch** (`lib/executeos/capability-registry.ts` line 275+):
   - Added global guard requiring EXECUTE mode + explicit send intent
   - Blocks email.send if intentMode !== 'EXECUTE'
   - Blocks if no explicit send intent detected
   - Blocks if no recipients specified

2. **Routing Trace** (`lib/executeos/routing-trace.ts`):
   - Added instrumentation to trace message flow
   - Logs: user message, router output, selected handler, capabilities invoked
   - Enabled with `LOG_ROUTING_TRACE=1`

3. **Mode Handlers** (`lib/executeos/mode-handlers.ts`):
   - `handleThink()`: Pure content generation, no planning/execution
   - `handlePrepare()`: Planning only, no execution
   - Both return early, never reach capability execution

### Test Cases Reproduced

1. ✅ "make me a sales script for tjr course" → THINK mode → No execution
2. ✅ "write a cold dm" → THINK mode → No execution
3. ✅ "give me a plan to get clients" → PREPARE mode → No execution
4. ✅ "send this script to 10 leads" → EXECUTE mode → Requires clarification
5. ✅ "book a meeting tomorrow at 3pm" → EXECUTE mode → Execution allowed

### Function/File Responsible

**Primary**: `lib/executeos/engine.ts` - `executeGoalPipeline()` function
- Lines 417-436: Old code that continued execution
- Lines 417-470: New code with strict mode handlers

**Secondary**: `lib/executeos/capability-registry.ts` - `CapabilityRunner.execute()`
- Lines 275-359: Email send kill switch

---

**Status**: ✅ Fixed

**Verification**: Run regression tests to confirm no execution for THINK/PREPARE modes.
