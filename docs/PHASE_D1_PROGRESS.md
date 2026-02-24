# Phase D1: Fix All Remaining Errors - Progress Report

## Status: In Progress

## Summary

Phase D1 aims to eliminate all test errors, migrate tests to canonical types, and ensure CI passes. This is a critical phase for reliability before beta launch.

## Current Test Status

### Test Failures Identified

1. **Team Workspaces Tests** (`tests/team-workspaces-handoffs.test.ts`)
   - **Issue**: Supabase mock not properly chaining methods
   - **Error**: `supabase.from is not a function` or `supabase.from(...).select(...).eq is not a function`
   - **Root Cause**: Mock needs to properly handle Supabase's chainable API pattern
   - **Status**: Investigating

2. **Task Filter Tests** (`tests/trust/task-filter.test.ts`)
   - **Issue**: Content prompts being routed incorrectly
   - **Error**: `expected 'CLARIFY' to be 'THINK'` and `expected 'THINK' to match /EXECUTE|CLARIFY/`
   - **Status**: Needs investigation

3. **Connector Health Tests** (`tests/connector-framework.test.ts`)
   - **Issue**: Similar Supabase mock chaining issue
   - **Error**: `supabase.from(...).select(...).eq(...).eq is not a function`
   - **Status**: Same root cause as #1

## Approach

### Strategy 1: Create Test Helper for Supabase Mocking

Create a reusable test helper that properly mocks Supabase's chainable API:

```typescript
// tests/helpers/supabase-mock.ts
export function createSupabaseMock() {
  const chain: any = {
    from: vi.fn(() => chain),
    select: vi.fn(() => chain),
    insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
    update: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    // Make chainable and thenable
    then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
  }
  return chain
}
```

### Strategy 2: Fix Individual Test Files

1. Fix Supabase mocks in all test files
2. Fix task filter routing logic
3. Fix connector health check mocks

## Next Steps

1. **Create Supabase Mock Helper** - Reusable helper for all tests
2. **Update All Test Files** - Use the helper instead of inline mocks
3. **Fix Task Filter Logic** - Ensure correct routing
4. **Run Full Test Suite** - Verify all tests pass
5. **Update CI Configuration** - Ensure tests run in CI

## Estimated Effort

- Supabase mock helper: 30 minutes
- Updating test files: 2-3 hours
- Fixing task filter: 1 hour
- Testing and verification: 1 hour
- **Total**: ~5-6 hours

## Notes

- Many test failures share the same root cause (Supabase mocking)
- Creating a reusable helper will fix multiple tests at once
- Task filter issues may require logic changes, not just test fixes

---

**Last Updated**: Phase D1 start
**Status**: Investigating root causes
