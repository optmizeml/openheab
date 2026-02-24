# PHASE 1 - Canonical Test Harness Complete

## Status: ✅ Complete

### Created/Enhanced Files

1. **`tests/helpers/setup.ts`** (NEW)
   - Sets deterministic environment (TZ=UTC, NODE_ENV=test)
   - Disables real network calls
   - Sets required env vars with safe defaults
   - Provides `setupFakeTimers()` for tests that need it
   - Adds global unhandled rejection trap

2. **`tests/helpers/common-mocks.ts`** (ENHANCED)
   - Uses robust `createSupabaseClientMock` from `supabase-chain.ts`
   - Provides OpenAI mock with `createOpenAIMock`
   - Includes Stripe mock (safe, no build-time init)
   - Exports `setupCommonMocks()` and `resetCommonMocks()`

3. **`tests/helpers/factories.ts`** (NEW)
   - `makeRouterOutput()` - Canonical router output factory
   - `makePlanStep()` - Plan step factory
   - `makeExecutionPlan()` - Execution plan factory
   - `makeConfidence()`, `makeReasoning()` - Supporting type factories
   - `makeRunRecord()`, `makeGoalRecord()`, `makeThreadRecord()` - DB record factories
   - `makeProofBundle()` - Proof bundle factory

4. **`tests/setup.ts`** (ENHANCED)
   - Now imports and calls `setupTestEnvironment()`
   - Installs common mocks globally
   - Sets up unhandled rejection trap

### Usage

#### In Test Files

```typescript
import { beforeEach, afterEach } from 'vitest'
import { resetTestState } from '@/tests/helpers/setup'
import { resetCommonMocks } from '@/tests/helpers/common-mocks'
import { makeRouterOutput, makeExecutionPlan } from '@/tests/helpers/factories'

beforeEach(() => {
  resetTestState()
  resetCommonMocks()
})

// Use factories instead of hand-rolling objects
const routerOutput = makeRouterOutput({ mode: 'THINK' })
const plan = makeExecutionPlan({ steps: [makePlanStep()] })
```

#### For Tests Needing Fake Timers

```typescript
import { setupFakeTimers } from '@/tests/helpers/setup'

beforeEach(() => {
  setupFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})
```

### Benefits

1. **Deterministic Environment** - All tests run with same env (UTC, test mode)
2. **No Real Network Calls** - Prevents accidental API calls in tests
3. **Consistent Mocks** - One source of truth for Supabase/OpenAI/Stripe
4. **Type Safety** - Factories ensure canonical types are used correctly
5. **Less Boilerplate** - Tests don't need to set up mocks individually

### Next Steps

1. Update existing tests to use factories (gradual migration)
2. Ensure all tests use `resetTestState()` in beforeEach
3. Proceed to PHASE 2: Fix top 5 failure signatures
