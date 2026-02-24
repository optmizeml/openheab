# Test Failures Tracking

**Last Updated:** 2026-01-30  
**Status:** Tracking 521 failures across multiple categories

---

## Failure Map

### Category Breakdown

| Category | Count | Root Cause | Priority |
|----------|-------|------------|----------|
| **TRUST/Routing** | ~10 | Task filter misclassification | HIGH |
| **Server-only imports** | ~20 | Client component importing server code | MEDIUM |
| **E2E/Playwright** | ~7 | Config issues, missing dev server | MEDIUM |
| **Mocking (Supabase)** | ~50 | Inconsistent mock setup | MEDIUM |
| **Mocking (OpenAI)** | ~30 | Missing API keys, mock setup | MEDIUM |
| **Logic/Assertions** | ~200 | Test expectations vs implementation | LOW |
| **Timeouts/Flaky** | ~10 | Async timing issues | LOW |
| **Certification Suite** | ~50 | Expanded test expectations | MEDIUM |
| **Other** | ~144 | Various | LOW |

---

## Critical Fixes Needed

### 1. Task Filter Routing (TRUST)
**File:** `lib/executeos/task-filter.ts`  
**Issue:** "develop a strategy" routes to PREPARE instead of THINK  
**Fix:** Ensure content planning verbs + nouns route to THINK, not PREPARE  
**Status:** IN PROGRESS

### 2. Server-Only Imports
**Issue:** Tests importing `server-only` modules  
**Files:** Multiple test files  
**Fix:** Mock server-only modules or use test utilities  
**Status:** PENDING

### 3. E2E Test Config
**Issue:** Playwright tests failing due to config  
**Files:** `tests/e2e/*.spec.ts`  
**Fix:** Fix Playwright config, ensure dev server available  
**Status:** PENDING

### 4. Mock Consistency
**Issue:** Inconsistent Supabase/OpenAI mocks  
**Fix:** Create shared mock utilities  
**Status:** PENDING

---

## Test Runner Config

**Command:** `npm test`  
**Framework:** Vitest  
**Config:** `vitest.config.ts`  
**Total Tests:** 1149  
**Current Failures:** 521  
**Target:** 0 failures

---

## Progress Tracking

- [ ] Fix task-filter routing (1 failure)
- [ ] Fix server-only imports (~20 failures)
- [ ] Fix E2E config (~7 failures)
- [ ] Standardize mocks (~80 failures)
- [ ] Fix logic/assertions (~200 failures)
- [ ] Fix timeouts/flaky (~10 failures)
- [ ] Update certification suite (~50 failures)
- [ ] Fix remaining (~144 failures)

---

**Next Review:** After task-filter fix
