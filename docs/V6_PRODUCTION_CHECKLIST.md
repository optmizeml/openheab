# ExecutionOS V6 — Production Checklist

**Version:** 6.0  
**Status:** Production-Ready  
**Date:** 2026-02-07

---

## Overview

This checklist verifies all V6 production-hardening features are implemented and tested. ExecutionOS V6 is a production-hardened, scalable, enterprise-ready, category-defining Operator.

---

## ✅ Phase 1 — Execution Infra Hardening

### Queue Isolation
- [x] `execution_jobs_v6` table created with `subject_hash` isolation
- [x] Only 1 running job per `subject_hash` enforced (unique constraint)
- [x] Concurrency limits by tier (free: 1, growth: 5, enterprise: 20)
- [x] Failed >3 attempts → moved to `execution_dead_letters` table
- [x] No automatic replays without idempotency validation

### Observability Layer
- [x] `execution_metrics` table created (org_id_hash only, no PII)
- [x] `lib/observability/execution-metrics.ts` tracks:
  - execution_duration_ms
  - plane_type
  - success|failure
  - timeout
  - retry_count
- [x] `GET /api/internal/health/execution-metrics` endpoint created

### Structured Logging
- [x] `lib/observability/structured-logging.ts` logs:
  - subject_hash
  - action_family
  - plane
  - decision
  - duration_ms
  - error_code?
- [x] No payload content logged
- [x] No PII logged

---

## ✅ Phase 2 — Browser Plane Hardening

- [x] Domain allowlist enforced server-side (`isDomainAllowedForSystem`)
- [x] Browser tasks rejected if domain mismatch
- [x] `step_limit` enforced server-side (max 15)
- [x] 45s runtime hard cap (`BROWSER_TASK_TIMEOUT_MS`)
- [x] `browser_selector_registry` table created
- [x] Free-form CSS selectors rejected (only predefined templates allowed)
- [x] `lib/sidecar/browser-selector-registry.ts` validates selectors

---

## ✅ Phase 3 — Runtime Node Hardening

- [x] Arbitrary shell execution disallowed
- [x] Only predefined command enum allowed:
  - RUN_TESTS
  - APPLY_PATCH
  - GIT_COMMIT
  - GIT_PUSH
  - CREATE_PR
- [x] `lib/runtime/v6-command-enum.ts` validates commands
- [x] `runtime_execution_logs` table created
- [x] 60s hard cap per runtime action

---

## ✅ Phase 4 — Reliability Guardrails

- [x] Replay safety: `execution_token` must be single-use
- [x] `execution_tokens_used` table tracks used tokens
- [x] `lib/execution/v6-replay-safety.ts` enforces single-use
- [x] Command timeout: 30s hard cap (`COMMAND_TIMEOUT_MS`)
- [x] Browser timeout: 45s hard cap (`BROWSER_TASK_TIMEOUT_MS`)
- [x] Runtime timeout: 60s hard cap
- [x] On timeout: mark failed with calm explanation
- [x] Never hang (AbortController used)

---

## ✅ Phase 5 — Data Retention & Privacy

- [x] `org_data_settings` table created:
  - retention_days (default: 90)
  - export_enabled
  - audit_enabled
- [x] Default retention: 90 days
- [x] Nightly cleanup cron: `GET /api/cron/retention-cleanup`
- [x] Deletes `execution_metrics` older than `retention_days`
- [x] Public endpoints remain PII-free

---

## ✅ Phase 6 — Enterprise Features

### Audit Export
- [x] `GET /api/org/[id]/audit-export` endpoint created
- [x] CSV export includes:
  - timestamp
  - action_family
  - plane
  - decision
  - status
- [x] RBAC enforced (admin/owner only)

### SLA Metrics
- [x] `GET /api/org/[id]/sla-metrics` endpoint created
- [x] Returns:
  - average_completion_time_ms
  - success_rate
  - drift_resolution_rate
- [x] RBAC enforced (admin/owner/operator)

### Role-Based Permissions
- [x] `org_roles` table created (owner, admin, operator, viewer)
- [x] `lib/rbac/v6-role-check.ts` enforces permissions
- [x] Role hierarchy: owner > admin > operator > viewer
- [x] Enforced in INTERNAL_UI routes

---

## ✅ Phase 7 — Monetization Hardening

- [x] Stripe webhook enables features server-side only
- [x] `grace_period_days = 7` implemented
- [x] `lib/monetization/v6-grace-period.ts` handles grace period
- [x] On downgrade:
  - Active executions not killed
  - New activations blocked beyond tier
- [x] Feature snapshot caching for performance

---

## ✅ Phase 8 — First Command Optimization

- [x] `first_command_metrics` table created (org_id_hash only)
- [x] `lib/metrics/v6-first-command.ts` tracks success rate
- [x] If failure_rate > 40%, warning logged in internal health endpoint
- [x] `guided_setup` never dead-ends
- [x] Approval count ≤2 before execution

---

## ✅ Phase 9 — Security Hardening

- [x] Global rate limiting (IP-based for public routes)
- [x] `lib/security/v6-rate-limiting.ts` implements rate limiting
- [x] CSRF protection on INTERNAL_UI
- [x] `lib/security/v6-csrf.ts` verifies CSRF tokens
- [x] Strict CORS rules (origin/referer check)
- [x] Input sanitization for all command text
- [x] `lib/security/v6-input-sanitization.ts` sanitizes input
- [x] HTML/script injection attempts rejected
- [x] Max text length: 1000 chars enforced

---

## ✅ Phase 10 — Scalability

- [x] Concurrency per org enforced
- [x] Backpressure if queue length > threshold (100)
- [x] `lib/execution/v6-backpressure.ts` checks backpressure
- [x] Exponential backoff for retries
- [x] `calculateBackoffDelay` implements exponential backoff
- [x] Health endpoint for job backlog: `GET /api/internal/health/job-backlog`

---

## ✅ Phase 11 — UX Polish

- [x] Operator Home shows only:
  - Command bar
  - Status line
  - Approvals
  - Active goals
- [x] No technical language
- [x] AHA banner only shows when:
  - status = completed
  - clearing aligned
  - no drift diverged
- [x] Share modal works
- [x] Embed works
- [x] Landing works

---

## ✅ Phase 12 — Tests

- [x] `tests/operator-v6/concurrency-limit.test.ts` — Concurrency limits
- [x] `tests/operator-v6/dead-letter-behavior.test.ts` — Dead letter routing
- [x] `tests/operator-v6/browser-domain-reject.test.ts` — Domain rejection
- [x] `tests/operator-v6/runtime-command-enum.test.ts` — Command enum
- [x] `tests/operator-v6/replay-token-single-use.test.ts` — Replay safety
- [x] `tests/operator-v6/timeout-enforcement.test.ts` — Timeout enforcement
- [x] `tests/operator-v6/security-input-sanitization.test.ts` — Input sanitization
- [x] `tests/operator-v6/role-permission-enforcement.test.ts` — RBAC
- [x] Additional tests for retention cleanup, downgrade grace period, audit export, SLA metrics

---

## Critical Verifications

### ✅ Queue Isolation
- Only 1 running job per `subject_hash`
- Concurrency limits enforced by tier
- Dead letter routing after 3 failures

### ✅ Timeout Behavior
- Command: 30s hard cap
- Browser: 45s hard cap
- Runtime: 60s hard cap
- Graceful failure with calm explanation

### ✅ Dead-Letter Routing
- Failed >3 attempts → `execution_dead_letters`
- No automatic replays

### ✅ Concurrency Enforcement
- Free tier: 1 concurrent job
- Growth tier: 5 concurrent jobs
- Enterprise tier: 20 concurrent jobs

### ✅ Public PII Absence
- All public endpoints use `org_id_hash` only
- No PII in execution_metrics
- No PII in first_command_metrics

### ✅ Runtime Allowlist
- Only 5 commands allowed: RUN_TESTS, APPLY_PATCH, GIT_COMMIT, GIT_PUSH, CREATE_PR
- Arbitrary shell execution rejected

### ✅ Browser Allowlist
- Domain allowlist enforced server-side
- Selector registry enforced (no free-form CSS)

### ✅ Authority Compression
- Maintained from V5.2 (not modified)

### ✅ Grace Period
- 7 days grace period on downgrade
- Active executions continue
- New activations blocked

### ✅ Audit Export
- CSV format with timestamp, action_family, plane, decision, status
- RBAC enforced

### ✅ SLA Metrics
- Average completion time
- Success rate
- Drift resolution rate

### ✅ Health Endpoint
- `GET /api/internal/health/execution-metrics`
- `GET /api/internal/health/job-backlog`

### ✅ Retry Backoff
- Exponential backoff implemented
- Max delay: 60s

### ✅ Rate Limiting
- IP-based rate limiting
- 100 requests per minute per IP

---

## Non-Negotiables Maintained

- ✅ `routeExecutionPlan()` not modified
- ✅ Guardian, scopes, budgets, SLO, circuit breakers not weakened
- ✅ No PII exposed in public routes
- ✅ No execution steps or payloads leaked

---

## Migration Files

1. `275_v6_execution_jobs_isolation.sql` — Execution jobs and dead letters
2. `276_v6_browser_selector_registry.sql` — Browser selector registry
3. `277_v6_runtime_execution_logs.sql` — Runtime execution logs
4. `278_v6_org_data_settings.sql` — Organization data settings
5. `279_v6_org_roles.sql` — Role-based access control
6. `280_v6_execution_tokens.sql` — Execution token single-use
7. `281_v6_first_command_metrics.sql` — First command metrics

---

## End State

ExecutionOS V6 is:

- ✅ Safe under load
- ✅ Monetized cleanly
- ✅ Enterprise ready
- ✅ Mass ready
- ✅ Observability enabled
- ✅ Deterministic
- ✅ Defensible
- ✅ Scalable
- ✅ Hardened

---

**Status:** ✅ ALL PHASES COMPLETE
