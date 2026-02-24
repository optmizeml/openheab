# Missing Items Checklist

## ✅ Verified Working

### 1. Core Functions ✅
- ✅ `applyConfidenceDial` - exists and is used correctly
- ✅ `generateCompletionState` - exists and is used correctly  
- ✅ `formatCompletionMessage` - exists and is used correctly
- ✅ `processMemoryCorrection` - exists (imported as `processMemoryCorrection`, not `integrateMemoryCorrection`)
- ✅ `handleNetworkFailure`, `handleModelTimeout`, `handleCancellation` - exist and are used in engine.ts
- ✅ `checkHumanFallibility`, `handleFallibilityDetection` - exist and are used
- ✅ `assessTaskRisk`, `requiresRiskConfirmation` - exist and are used

### 2. Database Tables ✅
- ✅ `risk_assessments` - created in migration 070
- ✅ `risk_acceptances` - created in migration 070
- ✅ `action_reversals` - created in migration 071
- ✅ `execution_actions` - created in migration 071
- ✅ `execution_states` - created in migration 072
- ✅ `execution_state_snapshots` - created in migration 072
- ✅ `user_confidence_dial` - created in migration 073
- ✅ `memory_corrections` - created in migration 074
- ✅ `user_onboarding` - created in migration 075

### 3. UI Components ✅
- ✅ All 6 UI components imported in chat-interface.tsx
- ✅ Onboarding check on mount
- ✅ Panic modal state management
- ✅ Explainability drawer attached to messages
- ✅ Undo/Mitigation UI attached to receipts

### 4. API Routes ✅
- ✅ `/api/undo/route.ts` - exists for undo actions
- ✅ `/api/memory/route.ts` - exists for memory operations

---

## ⚠️ Potential Issues Found

### 1. Missing Unified `handleChaosEvent` Function
**Status**: ✅ FIXED

**Issue**: The engine.ts called specific chaos handlers directly, but there was no unified `handleChaosEvent` function.

**Fix Applied**: 
- Created unified `handleChaosEvent` function in `chaos-hardening.ts` that routes different error types
- Updated `engine.ts` to use `handleChaosEvent` instead of specific handlers
- Also fixed `executionId` → `runId` issue

**Impact**: Low - improves maintainability and code clarity.

---

### 2. Missing `executionId` Variable Definition
**Status**: ⚠️ CRITICAL - needs verification

**Issue**: In `engine.ts`, `executionId` is used in chaos hardening calls (line 838, 846), but I need to verify it's defined.

**Check Needed**: Verify `executionId` is defined before use. It should be `runId` or needs to be created.

**Impact**: High - could cause runtime errors.

---

### 3. Memory Correction Not Fully Integrated
**Status**: ✅ FIXED

**Issue**: `processMemoryCorrection` was imported but not called in conversation-handler.

**Fix Applied**: Added call to `processMemoryCorrection` early in conversation handler, before human fallibility guard.

**Impact**: Medium - feature now works correctly.

---

### 4. Missing API Routes
**Status**: ⚠️ Some routes may be missing

**Missing Routes**:
- ❓ `/api/onboarding/golden-task/route.ts` - for golden first task execution
- ❓ `/api/confidence-dial/route.ts` - for setting confidence level
- ✅ `/api/undo/route.ts` - exists
- ✅ `/api/memory/route.ts` - exists

**Impact**: Medium - UI components may not be able to call backend functions.

---

### 5. Missing `applyConfidenceControl` vs `applyConfidenceDial` Clarification
**Status**: ⚠️ Both exist, need to verify usage

**Issue**: Two different confidence functions:
- `applyConfidenceControl` from `confidence-controller.ts` (line 458)
- `applyConfidenceDial` from `confidence-dial.ts` (line 1000)

**Check Needed**: Verify both are used correctly and not conflicting.

**Impact**: Low - both may serve different purposes.

---

### 6. Missing Error Handling for Missing Environment Variables
**Status**: ⚠️ Scripts fail without helpful messages

**Issue**: Migration verification and certification scripts fail immediately if env vars aren't set.

**Recommendation**: Add better error messages and fallback behavior.

**Impact**: Low - user experience issue.

---

### 7. Missing Integration Tests
**Status**: ⚠️ E2E tests exist but may not cover all scenarios

**Missing Test Coverage**:
- End-to-end test for panic detection → confirmation modal → cancellation
- End-to-end test for risk assessment → confirmation → execution
- End-to-end test for undo action flow
- End-to-end test for memory correction flow
- End-to-end test for confidence dial changes

**Impact**: Medium - features may work but not fully tested.

---

### 8. Missing Documentation
**Status**: ⚠️ Some features may lack documentation

**Missing Docs**:
- How to use confidence dial
- How to correct memory
- How undo/mitigation works
- How onboarding flow works
- How explainability drawer works

**Impact**: Low - user experience issue.

---

## 🔧 Recommended Fixes

### Priority 1 (Critical)
1. **Verify `executionId` definition in engine.ts** - Check if it's `runId` or needs to be created
2. **Verify memory correction is called** - Ensure `processMemoryCorrection` is invoked in conversation-handler

### Priority 2 (Important)
3. **Create unified `handleChaosEvent` function** - Clean up error handling
4. **Create missing API routes** - `/api/onboarding/golden-task` and `/api/confidence-dial`
5. **Add integration tests** - Test all new features end-to-end

### Priority 3 (Nice to Have)
6. **Add better error messages** - For missing environment variables
7. **Add user documentation** - For new features
8. **Clarify confidence functions** - Document when to use which

---

## Next Steps

1. **Verify executionId**: Check engine.ts to ensure `executionId` is properly defined
2. **Verify memory correction**: Check if `processMemoryCorrection` is called in conversation-handler
3. **Create missing API routes**: Add routes for onboarding and confidence dial
4. **Add integration tests**: Test all features end-to-end
5. **Add error handling**: Better messages for missing env vars
