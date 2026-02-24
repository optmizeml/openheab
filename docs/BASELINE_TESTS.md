# Baseline Test Output

**Date:** 2026-01-30

## Summary

### Test:trust
**Status:** ❌ FAILED (Exit code: 1)  
**Passed:** 25 tests  
**Failed:** 6 tests  
**Test Files:** 8 failed | 1 passed (9)

### Test:contracts
**Status:** ✅ PASSED (Exit code: 0)  
**Passed:** 5 tests  
**Test Files:** 1 passed (1)

### Test:boundaries
**Status:** ✅ PASSED (Exit code: 0)  
**Passed:** 1 test  
**Test Files:** 1 passed (1)

---

## test:trust Failures

### 1. Router Trust Check
**File:** `tests/always-on-trust.test.ts`  
**Test:** "should detect contradictory routing"  
**Error:** `expected 0 to be greater than 0`  
**Issue:** Router trust check not detecting violations

### 2. Content Trust Check - Execution Claims
**File:** `tests/always-on-trust.test.ts`  
**Test:** "should detect execution claims without proof"  
**Error:** `expected false to be true`  
**Issue:** Not detecting hallucination (execution claim without proof)

### 3. Content Trust Check - Factual Claims
**File:** `tests/always-on-trust.test.ts`  
**Test:** "should detect unsupported factual claims"  
**Error:** `expected false to be true`  
**Issue:** Not detecting hallucination (factual claim without citation)

### 4. Task Filter - Content Prompts
**File:** `tests/trust/task-filter.test.ts`  
**Test:** "should route all content prompts to THINK mode"  
**Error:** `expected 'CLARIFY' to be 'THINK'`  
**Issue:** Content prompts being routed to CLARIFY instead of THINK

### 5. Task Filter - Execution Prompts
**File:** `tests/trust/task-filter.test.ts`  
**Test:** "should route execution prompts with targets to EXECUTE mode"  
**Error:** `expected 'THINK' to match /EXECUTE|CLARIFY/`  
**Issue:** Execution prompts with targets being routed to THINK instead of EXECUTE/CLARIFY

### 6. Task Filter - Clarification
**File:** `tests/trust/task-filter.test.ts`  
**Test:** "should require clarification for execution without targets"  
**Error:** `actual value must be number or bigint, received "undefined"`  
**Issue:** `missingTargets?.length` is undefined

### Failed Test Suites (Missing OPENAI_API_KEY)
These suites failed due to missing environment variable:
- `tests/trust/demo-parity.test.ts`
- `tests/trust/email-guarantee.test.ts`
- `tests/trust/execute-mode.test.ts`
- `tests/trust/failure-modes.test.ts`
- `tests/trust/prepare-mode.test.ts`
- `tests/trust/think-mode.test.ts`

**Error:** `The OPENAI_API_KEY environment variable is missing or empty`

---

## test:contracts Results

✅ All 5 contract tests passed:
- API route authentication checks
- API route validation checks
- API route ownership checks

---

## test:boundaries Results

✅ All 1 boundary test passed:
- Server-only imports check

---

## Issues to Address

### High Priority
1. **Router routing logic** - Content prompts should route to THINK, not CLARIFY
2. **Execution routing** - Execution prompts with targets should route to EXECUTE/CLARIFY, not THINK
3. **Task filter return types** - `missingTargets` should be defined or optional properly
4. **Trust checks** - Router and content trust checks not detecting violations

### Medium Priority
5. **Test environment setup** - Some tests need OPENAI_API_KEY (may need mock setup)

---

## Next Steps

1. Fix router routing logic (Phase 3)
2. Fix task filter return types (Phase 1)
3. Implement trust check violations (Phase 6)
4. Set up test environment with mocks or env vars
