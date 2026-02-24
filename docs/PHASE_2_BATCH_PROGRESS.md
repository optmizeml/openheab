# Phase 2: Batch Fix Progress

**Date**: Current  
**Status**: 🟡 In Progress

## Progress Summary

### Tests Fixed
- ✅ `tests/unit/utils/locks.test.ts` - 7/7 tests passing
- ✅ `tests/marketplace.test.ts` - 12/12 tests passing
- 🟡 `tests/execution-queue.test.ts` - 8/13 tests passing (5 failures remaining)

### Overall Status
- **Test Failures**: 133 (down from 148)
- **Test Files Passing**: 24 (up from 23)
- **Test Files Failing**: 80 (down from 81)
- **Total Tests Passing**: 390 (up from 374)
- **Total Tests Failing**: 133 (down from 148)

## Fixes Applied

### Pattern: Supabase Mock Chaining
**Files Fixed**:
1. ✅ `tests/marketplace.test.ts` - Complete
2. 🟡 `tests/execution-queue.test.ts` - In progress

**Strategy**:
- Use inline mock factory (same pattern as team-workspaces-handoffs)
- Create `queryChain` from `mockSupabase.from()`
- Use `queryChain.then.mockImplementationOnce()` for awaitable chains
- Use `queryChain.single.mockResolvedValueOnce()` for single queries

## Remaining Work

### Next Files to Fix (Supabase Mock Issues)
1. `tests/team-os.test.ts` - Similar pattern
2. `tests/world-model.test.ts` - Supabase usage
3. `tests/video-processing.test.ts` - Supabase usage
4. Other Supabase-using tests

### Then: OpenAI Mock Issues
- Router tests
- Planner tests
- Clarifier tests

### Then: Canonical Type Issues
- Update deprecated type imports
- Use canonical type helpers

## Notes

- Marketplace test: Fully fixed (12/12)
- Execution-queue test: 8/13 passing, needs more work
- Pattern is working - can apply to other files systematically
