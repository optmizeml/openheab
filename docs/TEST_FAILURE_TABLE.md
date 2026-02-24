# Test Failure Table

**Baseline Run:** 2026-02-05  
**Total:** 656 failures across 51 test files  
**Pass Rate:** 1316/1979 (66.5%)

---

## Summary
- **Test Files:** 51 failed | 52 passed | 1 skipped (108 total)
- **Tests:** 656 failed | 1316 passed | 7 skipped (2033 total)
- **Errors:** 4 unhandled errors

---

## Failure Categories

### Category A: Mock/Setup Issues (~200 failures)
**Root Cause:** Missing or incorrect mock setup for Supabase/OpenAI/server-only  
**Fix:** Apply common-mocks.ts pattern

### Category B: Logic/Assertion Mismatches (~300 failures)
**Root Cause:** Test expectations don't match implementation behavior  
**Fix:** Review assertions and adjust or fix implementation

### Category C: Flaky Tests (~50 failures)
**Root Cause:** Timing issues, race conditions, non-deterministic behavior  
**Fix:** Add timeouts, fix race conditions, ensure deterministic data

### Category D: Implementation Stubs (~100 failures)
**Root Cause:** Functions return stub/empty data instead of real implementation  
**Fix:** Implement missing functionality

### Category E: JSON Parse Errors (~6 failures)
**Root Cause:** OpenAI mock responses not properly formatted as JSON  
**Fix:** Ensure mocks return valid JSON strings

---

## Key Files with Failures

| File | Failures | Category | Priority |
|------|----------|----------|----------|
| `tests/certification/1000-prompt-suite.test.ts` | 538 | Logic/Assertion | HIGH |
| `tests/trust/mode-lock.test.ts` | 35 | Logic/Assertion | HIGH |
| `tests/trust/router-regression-100.test.ts` | 20 | Logic/Assertion | HIGH |
| `tests/certification-suite-phase-k-expanded.test.ts` | 11 | Mock/Setup | MEDIUM |
| `tests/retention-loop-prod.test.ts` | 9 | Mock/Setup | MEDIUM |
| `tests/secrets-vault-policy.test.ts` | 8 | Mock/Setup | MEDIUM |
| `tests/truth-layer.test.ts` | 3 | JSON Parse/Logic | HIGH |
| `tests/local-operator-prod.test.ts` | 3 | Logic/Assertion | MEDIUM |
| `tests/research-runtime.test.ts` | 2 | Logic/Assertion | MEDIUM |
| `tests/personal-os-unification.test.ts` | 4 | Mock/Setup | MEDIUM |
| `tests/outcome-contracts.test.ts` | 2 | Logic/Assertion | MEDIUM |
| `tests/trust/email-guarantee.test.ts` | 3 | Logic/Assertion | HIGH |
| `tests/executeos/routing-regression.test.ts` | 4 | Logic/Assertion | HIGH |
| `tests/video-processing.test.ts` | 3 | Mock/Setup | MEDIUM |
| `tests/distribution-engine.test.ts` | 1 | Flaky | LOW |

---

## Detailed Failures

### Truth Layer (3 failures) - PHASE 2 TARGET
1. **Response Formatting** - `should format response with truth labels`
   - Error: `expected 'The company might be worth $100 milli…' to contain '[Uncertain]'`
   - Category: Logic/Assertion
   - Fix: Ensure `addTruthLabels` inserts labels correctly

2. **Claim Extraction** - `should extract claims that need verification`
   - Error: `expected 0 to be greater than 0`
   - Category: JSON Parse Error
   - Fix: Mock OpenAI response must be valid JSON string

3. **Edge Cases** - `should handle empty response`
   - Error: `expected 1 to be +0`
   - Category: Logic/Assertion
   - Fix: Handle empty response correctly

### TRUST Suite Failures (Key Files)

#### `tests/trust/mode-lock.test.ts` (35 failures)
- Category: Logic/Assertion
- Issue: Mode classification mismatches
- Priority: HIGH (TRUST invariant)

#### `tests/trust/router-regression-100.test.ts` (20 failures)
- Category: Logic/Assertion
- Issue: Router output doesn't match expectations
- Priority: HIGH (TRUST invariant)

#### `tests/trust/email-guarantee.test.ts` (3 failures)
- Category: Logic/Assertion
- Issue: Email execution guarantees not met
- Priority: HIGH (TRUST invariant)

#### `tests/executeos/routing-regression.test.ts` (4 failures)
- Category: Logic/Assertion
- Issue: Routing regression detection
- Priority: HIGH (TRUST invariant)

### Mock/Setup Failures

#### `tests/retention-loop-prod.test.ts` (9 failures)
- Error: `Cannot read properties of undefined (reading 'then')`
- Category: Mock/Setup
- Fix: Add Supabase mock setup

#### `tests/secrets-vault-policy.test.ts` (8 failures)
- Error: `Invalid key length` / `Cannot read properties of undefined`
- Category: Mock/Setup
- Fix: Fix encryption key mocks, add Supabase mocks

#### `tests/certification-suite-phase-k-expanded.test.ts` (11 failures)
- Error: `Cannot read properties of undefined (reading 'choices')`
- Category: Mock/Setup
- Fix: Add OpenAI mock setup

### JSON Parse Errors

#### `tests/truth-layer.test.ts`
- Error: `SyntaxError: Unexpected token 'T', "This claim"... is not valid JSON`
- Category: JSON Parse Error
- Fix: Ensure OpenAI mock returns valid JSON string

#### `tests/research-agent.test.ts`
- Error: `SyntaxError: Unexpected token 'S', "Summary: R"... is not valid JSON`
- Category: JSON Parse Error
- Fix: Ensure web search mock returns valid JSON

---

## Files with 0 Tests (Need Investigation)

- `tests/judgment.test.ts`
- `tests/swarm-execution.test.ts`
- `tests/user-model.test.ts`
- `tests/research-runtime-prod.test.ts`
- `tests/world-model-prod.test.ts`
- `tests/master-implementation.test.ts`

---

## E2E Test Failures (Playwright)

All E2E tests failing due to Playwright version conflict:
- `tests/e2e/auth.spec.ts`
- `tests/e2e/commands.spec.ts`
- `tests/e2e/key-journeys.spec.ts`
- `tests/e2e/orchestrator.spec.ts`
- `tests/e2e/smoke.spec.ts`
- `tests/e2e/undo-idempotency.spec.ts`

---

## Next Steps

1. **PHASE 2:** Fix Truth Layer (3 failures) - JSON parse + label formatting
2. **PHASE 3:** Fix TRUST Suite by category:
   - Category A: Mock/Setup (apply common-mocks)
   - Category B: Logic/Assertion (review TRUST invariants)
   - Category C: Flaky (add timeouts)
   - Category D: Stubs (implement)
   - Category E: JSON Parse (fix mock responses)

---

**Last Updated:** 2026-02-05  
**Status:** Baseline captured. Ready for systematic fixes.
