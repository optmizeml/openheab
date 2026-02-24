# TRUST Test Failures - Categorized

**Last Updated:** 2026-02-05  
**Total Failures:** ~59 tests across TRUST suite  
**Pass Rate:** 213/272 (78%)

---

## Failure Categories

### 1. Mock/Setup Issues (~15 failures)
**Root Cause:** Missing or incorrect mock setup for Supabase/OpenAI  
**Fix:** Apply common-mocks.ts pattern  
**Files Affected:**
- Various TRUST test files

### 2. Logic/Assertion Mismatches (~25 failures)
**Root Cause:** Test expectations don't match implementation behavior  
**Fix:** Review assertions and adjust or fix implementation  
**Examples:**
- Mode classification (THINK vs PREPARE vs EXECUTE)
- Confidence scores
- Action blocking logic

### 3. Flaky Tests (~10 failures)
**Root Cause:** Timing issues, race conditions, non-deterministic behavior  
**Fix:** Add timeouts, fix race conditions, ensure deterministic data  
**Examples:**
- Async operations without proper waits
- Tests depending on execution order
- Time-sensitive assertions

### 4. Implementation Stubs (~9 failures)
**Root Cause:** Functions return stub/empty data instead of real implementation  
**Fix:** Implement missing functionality  
**Examples:**
- Truth layer functions (partially fixed)
- Some analysis functions

---

## Detailed Breakdown

### Category 1: Mock/Setup Issues

**Pattern:**
```typescript
// Missing:
import { setupCommonMocks } from '@/tests/helpers/common-mocks'
setupCommonMocks()
```

**Fix:** Add common mocks at top of test files

### Category 2: Logic/Assertion Mismatches

**Common Patterns:**
- `expect(result.mode).toBe('THINK')` but getting 'PREPARE'
- `expect(result.confidence).toBeGreaterThan(0.8)` but getting 0.5
- `expect(executionBlocked).toBe(true)` but getting false

**Fix:** Review router/task-filter logic, adjust expectations, or fix implementation

### Category 3: Flaky Tests

**Common Patterns:**
- Tests pass sometimes, fail other times
- Timing-dependent assertions
- Race conditions in async operations

**Fix:** Add timeouts, use `vi.waitFor`, ensure deterministic test data

### Category 4: Implementation Stubs

**Common Patterns:**
- Functions return empty arrays/objects
- No actual OpenAI calls
- Stub implementations

**Fix:** Implement real functionality (like truth-layer fixes)

---

## Priority Fix Order

1. **High Priority:** Mock/Setup Issues (quick wins)
2. **Medium Priority:** Logic/Assertion Mismatches (need review)
3. **Low Priority:** Flaky Tests (identify first, then fix)
4. **Low Priority:** Implementation Stubs (longer-term)

---

## Next Steps

1. Apply common-mocks to all TRUST test files
2. Review and fix logic mismatches systematically
3. Identify flaky tests through repeated runs
4. Implement missing functionality for stubs

---

**Status:** Categorization complete. Ready for batch fixes.
