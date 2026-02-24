# PHASE 1 - Canonical Test Harness ✅ COMPLETE

## Summary

Created canonical test infrastructure that will fix hundreds of tests at once by providing:
1. Deterministic test environment
2. One source of truth for mocks
3. Type-safe factories for canonical types

## Files Created/Enhanced

### ✅ `tests/helpers/setup.ts` (NEW)
- Sets TZ=UTC for consistent timestamps
- Sets NODE_ENV=test
- Disables real network calls
- Sets required env vars with safe defaults
- Provides `setupFakeTimers()` for tests that need it
- Adds global unhandled rejection trap

### ✅ `tests/helpers/common-mocks.ts` (ENHANCED)
- Uses robust `createSupabaseClientMock` from `supabase-chain.ts`
- Provides OpenAI mock (hoisted for proper module mocking)
- Includes Stripe mock (safe, no build-time init)
- Exports `setupCommonMocks()` and `resetCommonMocks()`

### ✅ `tests/helpers/factories.ts` (NEW)
- `makeRouterOutput()` - Canonical router output
- `makePlanStep()` - Plan step
- `makeExecutionPlan()` - Execution plan
- `makeConfidence()`, `makeReasoning()` - Supporting types
- `makeRunRecord()`, `makeGoalRecord()`, `makeThreadRecord()` - DB records
- `makeProofBundle()` - Proof bundles

### ✅ `tests/setup.ts` (ENHANCED)
- Now imports and calls `setupTestEnvironment()`
- Installs common mocks globally
- Sets up unhandled rejection trap

## Next Steps

1. **PHASE 2**: Fix top 5 failure signatures using the triage report
2. **PHASE 3**: Split tests into release-blocking vs legacy
3. **PHASE 4**: Fix E2E port conflict
4. **PHASE 5**: Achieve green test:release suite

## Usage

```typescript
// In test files
import { beforeEach } from 'vitest'
import { resetTestState } from '@/tests/helpers/setup'
import { resetCommonMocks } from '@/tests/helpers/common-mocks'
import { makeRouterOutput } from '@/tests/helpers/factories'

beforeEach(() => {
  resetTestState()
  resetCommonMocks()
})

// Use factories
const routerOutput = makeRouterOutput({ mode: 'THINK' })
```
