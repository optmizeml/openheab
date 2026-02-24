# Launch Certification Contract

**Version**: 1.0  
**Last Updated**: Current  
**Status**: 🟡 In Progress

This document defines the **non-negotiable** pass criteria for a launch-certified build. Every item must pass before declaring the build ready for production.

---

## 🎯 Certification Goal

Produce a "Launch-Certified" build where:
- ✅ Build passes on clean machine
- ✅ 0 TypeScript errors
- ✅ 0 failing tests (unit + integration + e2e)
- ✅ All backend features are accessible via UI
- ✅ PREPARE + EXECUTE stream (feels ChatGPT-fast)
- ✅ Error tracking is installed and verified (Sentry)
- ✅ Required env vars are validated with friendly boot errors
- ✅ Stripe webhook logic works (or is safely disabled in non-prod)
- ✅ A single command runs the full certification suite and outputs a report
- ✅ We can deploy with confidence without users hitting obvious missing pieces

---

## 📋 Phase 0: Definition of "Done"

### Build Requirements

**Command**: `npm run build`  
**Must Pass**: ✅  
**Output**: No errors, successful build in `.next/`

**Criteria**:
- [ ] Build completes without errors
- [ ] No TypeScript compilation errors
- [ ] No missing dependencies
- [ ] All environment variables validated (non-blocking warnings OK in dev)
- [ ] Build works on clean machine (no local state required)

---

### TypeScript Requirements

**Command**: `npm run typecheck`  
**Must Pass**: ✅  
**Output**: `Found 0 errors.`

**Criteria**:
- [ ] 0 TypeScript errors
- [ ] 0 TypeScript warnings (or explicitly allowed)
- [ ] All types are properly defined
- [ ] No `any` types (or explicitly documented exceptions)

---

### Test Requirements

**Command**: `npm test`  
**Must Pass**: ✅  
**Output**: `Test Files  X passed | 0 failed`

**Criteria**:
- [ ] 0 failing unit tests
- [ ] 0 failing integration tests
- [ ] 0 failing contract tests (`npm run test:contracts`)
- [ ] 0 failing trust tests (`npm run test:trust`)
- [ ] 0 failing boundary tests (`npm run test:boundaries`)
- [ ] 0 failing certification tests (`npm run test:cert`)
- [ ] 0 failing performance tests (`npm run test:perf`)
- [ ] All tests pass on clean machine (no external dependencies)

**Test Scripts**:
- `npm test` - All unit tests
- `npm run test:trust` - Trust/security tests
- `npm run test:contracts` - Contract tests
- `npm run test:boundaries` - Boundary tests
- `npm run test:cert` - Certification suite
- `npm run test:perf` - Performance tests
- `npm run test:e2e` - E2E tests (Playwright)

---

### Environment Variable Requirements

**Command**: `npm run build` (must validate on build)  
**Must Pass**: ✅  
**Output**: Clear error messages for missing required vars

**Criteria**:
- [ ] Required env vars validated at build time
- [ ] Missing vars show friendly error messages with remediation
- [ ] Dev/local: Optional vars (Stripe, OAuth) allow graceful degradation
- [ ] Production: Required vars fail fast with clear errors
- [ ] `/api/healthz` endpoint validates env vars

**Required Variables** (must be set in production):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENAI_API_KEY`
- `NEXT_PUBLIC_APP_URL`

**Optional Variables** (graceful degradation if missing):
- `STRIPE_SECRET_KEY` - Billing disabled
- `STRIPE_WEBHOOK_SECRET` - Webhook returns 503
- `GOOGLE_CLIENT_ID` - OAuth disabled
- `SLACK_CLIENT_ID` - OAuth disabled

---

### Stripe Webhook Safety

**Command**: Manual test of `/api/stripe/webhook`  
**Must Pass**: ✅  
**Output**: Safe behavior when `STRIPE_WEBHOOK_SECRET` is missing

**Criteria**:
- [ ] Dev/local: Missing `STRIPE_WEBHOOK_SECRET` → Returns 503 with clear message
- [ ] Production: Missing `STRIPE_WEBHOOK_SECRET` → Fails deployment/boot with error
- [ ] No hidden runtime crashes
- [ ] Webhook route validates secret before processing

---

### Health Check Endpoint

**Command**: `curl http://localhost:3000/api/healthz`  
**Must Pass**: ✅  
**Output**: JSON with status checks

**Criteria**:
- [ ] Endpoint exists at `/api/healthz`
- [ ] Returns structured JSON:
  ```json
  {
    "status": "healthy" | "degraded" | "unhealthy",
    "checks": {
      "database": "ok" | "error",
      "env": "ok" | "error",
      "tables": "ok" | "error",
      "connectors": "ok" | "error"
    },
    "timestamp": "ISO string"
  }
  ```
- [ ] Checks database connectivity
- [ ] Checks required tables exist
- [ ] Checks required env vars exist (prod strict)
- [ ] Checks connector registry loads without errors
- [ ] Response time < 500ms

---

### UI Completeness Requirements

**Command**: Manual audit + E2E tests  
**Must Pass**: ✅  
**Output**: All backend features accessible via UI

**Criteria**:
- [ ] Explainability Drawer - Shows why system made decisions
- [ ] Confidence Dial UI - User can control confidence level (Conservative/Standard/Aggressive)
- [ ] Onboarding Wizard - First-time user flow (no dead ends)
- [ ] Panic/STOP ALL Modal - Emergency stop with clear recovery
- [ ] Undo/Mitigation UI - Can undo actions with mitigation options
- [ ] Memory Review/Correct/Forget UI - Can view and correct system memory
- [ ] All UI components have loading/error/success states
- [ ] No placeholder buttons
- [ ] No hidden pages only devs know about
- [ ] All UI reachable from main `/app` route

---

### Streaming Requirements

**Command**: Manual test + performance tests  
**Must Pass**: ✅  
**Output**: ChatGPT-fast perceived performance

**Criteria**:
- [ ] THINK mode streams tokens (already working)
- [ ] PREPARE mode streams plan tokens as generated
- [ ] EXECUTE mode streams status events immediately (SSE)
- [ ] First UI response within 300ms perceived (immediate "Got it..." message)
- [ ] Streaming begins within 500ms (local dev baseline)
- [ ] No polling for execution updates (SSE only)
- [ ] SSE reconnection with backoff
- [ ] No duplicate events (dedupe by event id)
- [ ] Graceful fallback to polling if SSE unavailable

**Performance Thresholds**:
- First response: < 300ms perceived
- Streaming start: < 500ms
- THINK mode: < 300ms to first token
- PREPARE mode: < 1.2s to first token
- EXECUTE mode: < 300ms to status update

---

### Error Tracking Requirements

**Command**: Manual test + verification  
**Must Pass**: ✅  
**Output**: Sentry captures errors with context

**Criteria**:
- [ ] Sentry installed and configured (client + server)
- [ ] Captures request IDs and user IDs (privacy-safe)
- [ ] Captures router mode decisions + run id in breadcrumbs (no secrets)
- [ ] "Export debug bundle" button attaches last errors
- [ ] Test error in dev triggers Sentry event
- [ ] No secrets leaked in error reports
- [ ] Error grouping works correctly

---

### Gold Path E2E Tests

**Command**: `npm run test:e2e`  
**Must Pass**: ✅  
**Output**: All gold path tests pass

**Criteria**:
- [ ] "Make me a sales script" → THINK → returns script, NO execution UI/drawer
- [ ] "Create outreach plan" → PREPARE → shows plan, NO send steps
- [ ] "Send this to 5 leads" → EXECUTE → requires Gmail connected, shows proof or clear pause
- [ ] Browser operator fallback path → shows proof screenshots
- [ ] STOP ALL mid-run → stops immediately, no background actions, can resume safely

---

### Certification Command

**Command**: `npm run certify`  
**Must Pass**: ✅  
**Output**: `docs/CERTIFICATION_REPORT.md` with pass/fail + metrics

**Criteria**:
- [ ] Single command runs all checks:
  - Build
  - TypeScript check
  - Unit tests
  - Contract tests
  - Trust tests
  - Boundaries tests
  - E2E tests
  - Performance tests
- [ ] Outputs structured report:
  - Pass/fail for each check
  - Metrics (test count, pass rate, performance)
  - Timestamp
  - Git commit hash
- [ ] Exit code 0 = all passed, non-zero = failed

---

## 📊 Current Status

### Build
- [x] ✅ Passes on clean machine
- [x] ✅ TypeScript errors: 0 (fixed)
- [x] ✅ Build errors: 0 (STRIPE_WEBHOOK_SECRET validation fixed)

### Tests
- [ ] ⚠️ Unit tests: 149 failures, 374 passing (Phase 2 in progress)
- [ ] ⚠️ Contract tests: Status unknown
- [ ] ⚠️ Trust tests: Status unknown
- [ ] ⚠️ Boundary tests: Status unknown
- [ ] ⚠️ E2E tests: Status unknown

### Phase Progress
- [x] ✅ Phase 0: Certification contract defined
- [x] ✅ Phase 1: Env + Boot Hardening complete
- [ ] 🟡 Phase 2: Fix all test failures (in progress - 149 remaining)

### Environment
- [ ] ⚠️ Validation exists but not enforced at boot
- [ ] ⚠️ Stripe webhook safety: Partial (fails build, needs graceful dev mode)
- [ ] ❌ Health check endpoint: Missing

### UI
- [ ] ❌ Explainability Drawer: Missing
- [ ] ❌ Confidence Dial UI: Missing
- [ ] ❌ Onboarding Wizard: Missing
- [ ] ❌ Panic Modal: Missing
- [ ] ❌ Undo/Mitigation UI: Missing
- [ ] ❌ Memory Review UI: Missing

### Streaming
- [ ] ✅ THINK mode: Streaming works
- [ ] ❌ PREPARE mode: No streaming
- [ ] ❌ EXECUTE mode: No streaming (polling only)

### Error Tracking
- [ ] ❌ Sentry: Not installed

### Certification Command
- [ ] ❌ `npm run certify`: Not implemented

---

## 🎯 Certification Report Format

When `npm run certify` runs, it must produce `docs/CERTIFICATION_REPORT.md`:

```markdown
# Certification Report

**Date**: ISO timestamp
**Git Commit**: hash
**Build**: pass/fail
**TypeScript**: pass/fail (0 errors)
**Tests**: pass/fail (X passed, 0 failed)
**Environment**: pass/fail
**Health Check**: pass/fail
**UI Completeness**: pass/fail
**Streaming**: pass/fail
**Error Tracking**: pass/fail
**E2E Gold Paths**: pass/fail

## Metrics
- Test Files: X passed | 0 failed
- Tests: X passed | 0 failed
- Performance: [metrics]
- Coverage: [if available]

## Status
✅ CERTIFIED | ❌ NOT CERTIFIED
```

---

## ✅ Certification Checklist

Before declaring "Launch-Certified", verify:

- [ ] `npm run certify` passes with exit code 0
- [ ] `docs/CERTIFICATION_REPORT.md` shows all ✅
- [ ] Build works on clean machine
- [ ] All tests pass
- [ ] All UI components accessible
- [ ] Streaming works for all modes
- [ ] Sentry captures test error
- [ ] Health check returns healthy
- [ ] Stripe webhook safe in dev
- [ ] E2E gold paths pass

---

**This is the contract. Everything must make this contract pass.**
