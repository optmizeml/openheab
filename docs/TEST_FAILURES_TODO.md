# Test Failures TODO - Phase 2

**Date**: Current  
**Status**: 🟡 In Progress  
**Goal**: 0 failing tests

## Current Status

- **Total Test Files**: 104
- **Passing**: 23
- **Failing**: 81
- **Total Tests**: 523
- **Passing**: 375
- **Failing**: 148

## Failure Categories

### 1. Supabase Mock Issues
**Count**: ~20-30 failures  
**Root Cause**: Tests using old mock patterns, not using `createSupabaseMock()` helper  
**Fix Strategy**: 
- Update all tests to use `createSupabaseMock()` from `tests/helpers/supabase-mock.ts`
- Ensure proper chaining for `.delete().eq()`, `.update().eq()`, etc.
- Use `queryChain` pattern for chained calls

**Files to Fix**:
- ✅ `tests/unit/utils/locks.test.ts` - FIXED
- `tests/team-workspaces-handoffs.test.ts` - Already using correct pattern
- Other files using Supabase mocks

### 2. Canonical Type Issues
**Count**: ~30-40 failures  
**Root Cause**: Tests using old type definitions instead of canonical types  
**Fix Strategy**:
- Update tests to use `RouterOutputCanonical`, `ExecutionPlanCanonical`, `EventKindCanonical`
- Use helpers from `tests/helpers/canonical.ts`
- Remove references to deprecated types

**Files to Fix**:
- Tests importing from deprecated router/planner types
- Tests creating ad-hoc mocks instead of using canonical helpers

### 3. LLM Mock Issues
**Count**: ~20-30 failures  
**Root Cause**: Tests hitting real APIs or using brittle mocks  
**Fix Strategy**:
- Create `lib/test/llm-mock.ts` with deterministic fixtures
- Mock OpenAI, router, planner, clarifier calls
- Ensure no external network calls in tests

**Files to Fix**:
- Tests that call real LLM APIs
- Tests that don't mock router/planner/clarifier

### 4. Deprecated Module References
**Count**: ~10-20 failures  
**Root Cause**: Tests importing from deprecated modules  
**Fix Strategy**:
- Update imports to use current modules
- Remove references to deprecated router/planner versions

### 5. Type Mismatches
**Count**: ~20-30 failures  
**Root Cause**: Type mismatches between test mocks and actual types  
**Fix Strategy**:
- Use canonical type adapters
- Ensure test mocks match actual function signatures

### 6. Other Issues
**Count**: ~20-30 failures  
**Root Cause**: Various (network calls, timing issues, etc.)  
**Fix Strategy**: Fix case by case

## Fix Plan

### Phase 2.1: Supabase Mock Standardization ✅ IN PROGRESS
- [x] Fix `tests/unit/utils/locks.test.ts`
- [ ] Audit all test files for Supabase usage
- [ ] Update to use `createSupabaseMock()` helper
- [ ] Ensure proper chaining patterns

### Phase 2.2: Canonical Type Migration
- [ ] Identify all tests using old types
- [ ] Update to use canonical types
- [ ] Use `tests/helpers/canonical.ts` helpers
- [ ] Remove deprecated type imports

### Phase 2.3: LLM Mock Infrastructure
- [ ] Create `lib/test/llm-mock.ts`
- [ ] Add fixtures for router/planner/clarifier
- [ ] Update tests to use LLM mocks
- [ ] Ensure no external API calls

### Phase 2.4: Deprecated Module Cleanup
- [ ] Find all deprecated module imports
- [ ] Update to current modules
- [ ] Remove old test files if needed

### Phase 2.5: Type Mismatch Fixes
- [ ] Fix type mismatches in test mocks
- [ ] Use type adapters where needed
- [ ] Ensure test types match production types

### Phase 2.6: Remaining Issues
- [ ] Fix remaining failures case by case
- [ ] Add missing test utilities
- [ ] Fix timing/async issues

## Progress Tracking

**Last Updated**: Current  
**Tests Fixed**: 1 file (locks.test.ts)  
**Remaining**: ~147 failures across ~80 files

## Notes

- All fixes must maintain test intent
- Use canonical types everywhere
- No external network calls in tests
- All mocks must be deterministic
