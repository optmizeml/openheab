# Digital Self OS - Test Plan

## Overview

This document describes the test suite for Digital Self OS, covering E2E tests (Playwright) and unit tests (Vitest).

## Running Tests

### Unit Tests (Vitest)
```bash
# Run all unit tests
npm run test

# Run in watch mode
npm run test:watch

# Run with coverage
npm run test -- --coverage
```

### E2E Tests (Playwright)
```bash
# Run all E2E tests
npm run test:e2e

# Run with UI mode
npm run test:e2e:ui

# Run specific test file
npx playwright test tests/e2e/gmail.spec.ts
```

## Test Coverage

### Unit Tests (Vitest)

#### Core Functions
- **Token Refresh** (`lib/google/oauth.ts`)
  - ✅ Token refresh on expiry
  - ✅ Error handling for failed refresh
  - ✅ Token update in database

- **Rate Limiting** (`lib/reliability/rate-limit.ts`)
  - ✅ Exponential backoff calculation
  - ✅ Rate limit error detection
  - ✅ Retry logic with max attempts

- **Permission Checking** (`lib/permissions/check.ts`)
  - ✅ Default permission level (approval)
  - ✅ Permission level validation
  - ✅ Forbidden action handling

- **Idempotency** (`lib/reliability/idempotency.ts`)
  - ✅ Request ID generation
  - ✅ Dedupe key generation
  - ✅ Duplicate detection

### E2E Tests (Playwright)

#### Authentication Flow
- **File**: `tests/e2e/auth.spec.ts`
- **Coverage**:
  - ✅ User login
  - ✅ User signup
  - ✅ Onboarding flow
  - ✅ Session persistence

#### Gmail Integration
- **File**: `tests/e2e/gmail.spec.ts`
- **Coverage**:
  - ✅ Connect Google OAuth
  - ✅ Manual Gmail sync
  - ✅ View synced messages
  - ✅ Draft reply generation
  - ✅ Send reply and verify sent state

#### Calendar Integration
- **File**: `tests/e2e/calendar.spec.ts`
- **Coverage**:
  - ✅ Calendar sync
  - ✅ View calendar events
  - ✅ Accept meeting (verify DB + UI)
  - ✅ Decline meeting (verify DB + UI)

#### Daily Plan Generation
- **File**: `tests/e2e/daily-plan.spec.ts`
- **Coverage**:
  - ✅ Generate daily plan
  - ✅ Verify plan created in DB
  - ✅ Verify plan displayed in UI
  - ✅ Verify dropped items shown

#### Actions Audit Log
- **File**: `tests/e2e/actions.spec.ts`
- **Coverage**:
  - ✅ View action log
  - ✅ Filter by agent
  - ✅ View action details
  - ✅ Override action

#### Slack Integration (Optional)
- **File**: `tests/e2e/slack.spec.ts`
- **Coverage**:
  - ✅ Connect Slack OAuth
  - ✅ Sync Slack messages
  - ✅ View messages in dashboard

## Test Requirements

### Prerequisites
- Supabase instance with migrations run
- Test Google account (for Gmail/Calendar tests)
- Test Slack workspace (for Slack tests)
- Environment variables configured in `.env.test`

### Test Data
- Test user credentials stored in `.env.test`
- Test OAuth credentials for integrations
- Mock data for unit tests

### Test Isolation
- Each E2E test is independent
- Database cleaned between test runs (if using test DB)
- OAuth tokens mocked or using test accounts

## Reliability Features Tested

### Idempotency
- ✅ Duplicate sync requests don't create duplicates
- ✅ Same message/event synced multiple times = single record
- ✅ Request IDs prevent duplicate processing

### Rate Limiting
- ✅ Rate limit errors handled gracefully
- ✅ Exponential backoff on rate limits
- ✅ Retries with backoff for transient errors

### Sync Locks
- ✅ Concurrent syncs for same user/integration prevented
- ✅ Lock expiration after timeout
- ✅ Lock release on completion

### Permission Enforcement
- ✅ Server-side permission checks enforced
- ✅ DRAFT_ONLY vs AUTO_EXECUTE behavior
- ✅ FORBIDDEN actions blocked

### Observability
- ✅ Correlation IDs in logs
- ✅ Metrics tracked for all operations
- ✅ PII sanitized in logs

## Security Testing

### OAuth
- ✅ Scope validation (least privilege)
- ✅ Token encryption at rest
- ✅ Token refresh on expiry

### CSRF Protection
- ✅ POST endpoints protected (Next.js built-in)
- ✅ Origin validation for OAuth callbacks

### Data Sanitization
- ✅ PII removed from logs
- ✅ Email addresses sanitized
- ✅ Tokens never logged

## Test Results

After running tests, check:
- All unit tests pass
- All E2E tests stable (no flaky failures)
- Coverage > 80% for core functions
- No duplicate sends/responses on repeated sync

## Continuous Integration

Tests run automatically on:
- Pull requests
- Main branch commits
- Nightly runs (full E2E suite)

## Known Limitations

- E2E tests require real OAuth connections (use test accounts)
- Some tests require network access (API calls)
- Slack tests require test workspace
