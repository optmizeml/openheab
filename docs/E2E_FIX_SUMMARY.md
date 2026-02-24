# E2E Test Fix Summary

## Issue
Playwright tests failing with: `Playwright Test did not expect test.describe() to be called here`

## Root Cause
- Version conflict between `playwright` (^1.58.0) and `@playwright/test` (^1.40.1 → ^1.57.0)
- Test files using Vitest (`*.test.ts`) mixed with Playwright tests (`*.spec.ts`) in e2e directory

## Fixes Applied

### 1. Moved Non-Playwright Tests
- Moved `tests/e2e/certification-flow.test.ts` → `tests/certification-flow.test.ts` (Vitest test)
- Moved `tests/e2e/golden-flows.test.ts` → `tests/golden-flows.test.ts` (Mixed - uses Playwright API but imports Vitest modules)

### 2. Updated Playwright Config
- Added `testMatch: /\.spec\.ts$/` to only run `.spec.ts` files in e2e directory

### 3. Version Alignment
- Updated `@playwright/test` to `^1.57.0` in devDependencies
- Removed duplicate entry from dependencies

## Remaining Issue
Playwright version conflict still exists. The error suggests there may be nested `@playwright/test` installations.

## Next Steps
1. Check for nested Playwright installations: `npm ls @playwright/test`
2. Clean install: `rm -rf node_modules package-lock.json && npm install`
3. Verify E2E tests run: `npm run test:e2e`

## Test Files Status
- ✅ `tests/e2e/auth.spec.ts` - Playwright (should work)
- ✅ `tests/e2e/commands.spec.ts` - Playwright (should work)
- ✅ `tests/e2e/key-journeys.spec.ts` - Playwright (should work)
- ✅ `tests/e2e/orchestrator.spec.ts` - Playwright (should work)
- ✅ `tests/e2e/smoke.spec.ts` - Playwright (should work)
- ✅ `tests/e2e/undo-idempotency.spec.ts` - Playwright (should work)
- ⚠️ `tests/certification-flow.test.ts` - Moved (Vitest)
- ⚠️ `tests/golden-flows.test.ts` - Moved (Mixed)
