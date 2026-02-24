# E2E Setup Note

## Issue
Playwright E2E tests fail with: "http://localhost:3000 is already used"

## Root Cause
The dev server is already running on port 3000, and Playwright's webServer config is trying to start a new server even with `reuseExistingServer: true`.

## Solution Options

### Option 1: Stop Dev Server Before Running E2E Tests
```bash
# Stop the dev server
kill $(lsof -ti:3000)

# Then run E2E tests
npx playwright test tests/e2e/setup.spec.ts
```

### Option 2: Use Different Port for E2E Tests
Modify `playwright.config.ts` to use a different port:
```typescript
use: {
  baseURL: process.env.TEST_BASE_URL || 'http://localhost:3001',
},
webServer: {
  command: 'npm run dev',
  url: 'http://localhost:3001',
  port: 3001,
  reuseExistingServer: !process.env.CI,
}
```

### Option 3: Run E2E Tests in CI Only
E2E tests are primarily for CI/CD. For local development, run unit tests instead.

## Current Status
- ✅ E2E test files created (`tests/e2e/setup.spec.ts`, `tests/e2e/gold-flows.spec.ts`)
- ✅ Playwright config exists (`playwright.config.ts`)
- ⚠️ Needs dev server management for local testing

## Recommendation
For now, E2E tests should be run in CI where the webServer config will properly start the server. For local verification, use unit tests and integration tests.
