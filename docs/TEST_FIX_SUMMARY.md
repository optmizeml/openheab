# Supabase Mock Insert Fix - Summary

## Problem
The Supabase query builder mock was not properly handling `await supabase.from('table').insert({...})` calls. The insert handler was not being invoked, causing 8 test failures in `tests/retention-loop-prod.test.ts`.

## Root Cause
The original implementation used closure-based state management with variables in the outer scope. When methods were wrapped with `vi.fn()`, the state wasn't properly preserved across chained method calls, and the `then()` method wasn't correctly executing queries when awaited.

## Solution
Rewrote the mock using a class-based approach (`SupabaseQueryMock`) that:
1. Stores all query state in a single `ctx` object (`this.ctx`)
2. Implements proper thenable behavior - `then()` executes the query when called
3. Handles both `await query` and `await query.then(...)` patterns
4. Preserves state across chained method calls
5. Supports idempotent behavior (caching results when awaited multiple times)

## Key Changes

### Class-Based Implementation
- Created `SupabaseQueryMock` class with `ctx` object for state management
- All chain methods (`from`, `insert`, `select`, etc.) mutate `this.ctx` and return `this`
- `execute()` method processes the query based on `ctx.operation`
- `then()` method calls `execute()` when awaited

### Thenable Behavior
- `then()` only executes if an operation is set (insert, update, delete, or select)
- If no operation is set (e.g., `await client.from('table')`), returns default response
- Properly handles `insert().select().single()` pattern by storing inserted rows

### Array Handling
- Insert handler receives values as-is (both object and array supported)
- Response normalization handles both single object and array responses
- `insert().select()` returns the inserted rows

## Test Coverage
Created `tests/helpers/supabase-chain.insert.test.ts` with 5 test cases:
1. ✅ `await client.from('table').insert({...})` invokes handler
2. ✅ `await client.from('table').insert({...}).select().single()` works
3. ✅ `await client.from('table').insert({...}).then(...)` works
4. ✅ Array inserts work correctly
5. ✅ Idempotent behavior (awaiting same query twice returns cached result)

## Debug Support
Added debug logging behind `DEBUG_SUPABASE_MOCK=1` environment variable:
- Logs table, operation, values, selectCalled, etc.
- Logs when insert handler is called
- Logs query execution and results

## Status
- ✅ Isolated insert tests: 5/5 passing
- ⚠️ Retention loop tests: Still investigating (8 failures remain)
  - Mock works in isolation but may have issues with test setup/hoisting

## Next Steps
1. Investigate why retention loop tests aren't using the mock correctly
2. Check if `vi.mock()` hoisting is causing issues with array references
3. Verify that `createClient()` is returning the mocked client
