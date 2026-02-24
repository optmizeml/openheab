# Certification Suite

## Overview

The Certification Suite ensures ExecuteOS meets all quality and trust requirements before deployment. Must pass before deploy.

## Test Suites

### 1. Routing Certification (1,000+ tests)
**File**: `tests/certification/routing-certification.test.ts`

Tests:
- 1,000+ prompt routing tests
- Mode correctness (THINK/PREPARE/EXECUTE)
- No execution for deliverables
- Proper clarification for ambiguous requests
- Regression tests for previously failed prompts

### 2. TRUST Certification
**File**: `tests/certification/trust-certification.test.ts`

Tests:
- Content ≠ Execution (never violated)
- Execution requires explicit consent
- No hallucinated actions
- Proof or honesty
- No dead ends
- Reversibility first

### 3. Security Certification (50+ tests)
**File**: `tests/certification/security-certification.test.ts`

Tests:
- RLS policies enforced
- Ownership checks work
- Permission bypass impossible
- Audit logs immutable

### 4. Reliability Certification (50+ tests)
**File**: `tests/certification/reliability-certification.test.ts`

Tests:
- Timeouts handled gracefully
- Retries work correctly
- STOP ALL halts everything
- Kill switch works
- Idempotency prevents duplicates
- Circuit breakers open after failures

### 5. Browser Operator Certification (100+ tests)
**File**: `tests/certification/browser-operator-certification.test.ts` (to be created)

Tests:
- Robust selectors work
- CAPTCHA detection works
- Retry logic works
- Proof capture works
- Safe submit guard works

### 6. Connector Contract Tests (100+ tests)
**File**: `tests/certification/connector-contract-certification.test.ts` (to be created)

Tests:
- All connectors return expected shapes
- Error handling works
- Token refresh works
- Rate limiting works

### 7. Load Tests (20+ tests)
**File**: `tests/certification/load-certification.test.ts` (to be created)

Tests:
- SSE handles concurrent connections
- Queue handles load
- Database handles concurrent writes
- API handles rate limits

## CI Gates

CI must fail if:
- Any TRUST law breaks
- Any "deliverable" triggers execution UI
- Any external action lacks proof bundle
- Any permission bypass possible
- Any RLS policy fails
- Any test suite fails

## Running Certification

```bash
# Run all certification tests
npm run certify

# Run specific suite
npm test tests/certification/routing-certification.test.ts
npm test tests/certification/trust-certification.test.ts
npm test tests/certification/security-certification.test.ts
npm test tests/certification/reliability-certification.test.ts
```

## Adding New Tests

1. Add test to appropriate certification suite
2. Ensure it follows TRUST-LOCK laws
3. Run full suite to verify no regressions
4. Update this documentation

## Success Criteria

All certification tests must pass:
- ✅ 1,000+ routing tests passing
- ✅ 100+ browser operator tests passing
- ✅ 100+ connector contract tests passing
- ✅ 50+ security tests passing
- ✅ 50+ reliability tests passing
- ✅ 20+ load tests passing
- ✅ 0 TRUST law violations
- ✅ 0 permission bypasses
- ✅ 0 RLS policy failures
