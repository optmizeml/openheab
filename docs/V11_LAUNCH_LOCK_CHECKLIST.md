# ExecutionOS V11 — Launch Lock Checklist

**Version:** 11.0  
**Status:** Pre-Launch Verification  
**Date:** 2026-02-07

---

## Overview

This checklist verifies all V11 production hardening, chaos resilience, and mass-launch readiness. All items must pass before launch.

---

## ✅ Phase 1: Chaos Hardening

### Dead-End Prevention
- [ ] Command pipeline always returns one of 5 outcomes
- [ ] No null or empty responses
- [ ] Fallback result created for uncaught states
- [ ] All error paths tested

### Layout Drift Suppression
- [ ] Layout changed detection works (2 failures in 10 min)
- [ ] Domain template disabled for 1 hour after drift
- [ ] System feed entry created
- [ ] No infinite retry loops

### Runtime Sandbox Enforcement
- [ ] CWD validation (no parent traversal)
- [ ] Command enum validation
- [ ] Shell metacharacter detection
- [ ] Environment token detection
- [ ] Security events logged

---

## ✅ Phase 2: First Impression Guarantee

- [ ] New solo user detection works
- [ ] Primary CTA shows "Connect one system to begin."
- [ ] 4 tappable suggestions displayed
- [ ] Clicking suggestion creates immediate connect_provider approval
- [ ] No clarification asked before connect
- [ ] First click leads to action

---

## ✅ Phase 3: Load Shock Guard

- [ ] Queue depth check works (80% threshold)
- [ ] Load shedding creates approval_required
- [ ] Backoff delay calculated correctly
- [ ] Load shed events recorded
- [ ] No queue overflow

---

## ✅ Phase 4: Stability Surface

- [ ] Stability improvement recorded (20% threshold)
- [ ] Drift prevention recorded
- [ ] Rate limit enforced (1 per subject per 24h)
- [ ] No spam in feed

---

## ✅ Phase 5: Anti-Overwhelm UX

- [ ] Operator home has max 6 visible elements
- [ ] No technical labels
- [ ] No percentages unless expanded
- [ ] No red unless truly blocked
- [ ] "Action required" only when approvals exist
- [ ] Mobile-first CSS

---

## ✅ Phase 6: Monetization Integrity

- [ ] Free tier never blocks verification
- [ ] Free tier never blocks clearing
- [ ] Free tier never blocks view-only status
- [ ] Free tier gates: goals (1), browser (5/day), authority compression
- [ ] Upgrade approval created with correct copy (≤80/≤120/≤120)
- [ ] Redirect URL correct

---

## ✅ Phase 7: Security & Privacy Sweep

### Public Endpoints
- [ ] No org_id in `/api/public/clearing/[executionEventId]`
- [ ] No org_id in `/public/v/[executionEventId]`
- [ ] No subject_fingerprint in public responses
- [ ] No execution plan steps in any response
- [ ] No internal IDs in UI

### Input Validation
- [ ] Max length enforced (500 chars)
- [ ] HTML stripped
- [ ] Markdown stripped
- [ ] CSRF token required for POST routes

### Rate Limiting
- [ ] Public pages have rate limit
- [ ] Rate limit enforced correctly

---

## ✅ Phase 8: Traffic Surge Test

Run `scripts/v11-surge-test.ts`:

- [ ] 200 command submissions handled
- [ ] 50 browser tasks handled
- [ ] 20 runtime tasks handled
- [ ] Queue depth stable (< 100)
- [ ] No memory spikes
- [ ] No execution bypass
- [ ] No dead-letter overflow
- [ ] No routeExecutionPlan errors

---

## ✅ Phase 9: Health Endpoint

Test `GET /api/internal/health/v11`:

- [ ] Returns first_command_success_rate
- [ ] Returns time_to_first_outcome_p95
- [ ] Returns browser_failure_rate
- [ ] Returns runtime_failure_rate
- [ ] Returns queue_depth
- [ ] Returns load_shed_events
- [ ] Returns drift_rate_7d
- [ ] Returns fragility_avg
- [ ] Returns authority_compression_rate
- [ ] Returns share_link_usage
- [ ] No PII in response
- [ ] INTERNAL_UI route class

---

## ✅ Phase 10: Manual Scenario Tests

### Browser Chaos Simulation
- [ ] Layout changed twice → domain disabled
- [ ] Manual login required → resume URL generated
- [ ] Selector missing → calm error message

### Runtime Malicious Attempt
- [ ] Parent traversal attempt → blocked
- [ ] Shell metacharacter → blocked
- [ ] Environment token access → blocked
- [ ] Invalid command enum → blocked

### Queue Overload Test
- [ ] Queue depth > 80% → load shedding
- [ ] Approval created → retry after backoff
- [ ] No silent failures

### Public Leak Inspection
- [ ] Public verification page → no org_id
- [ ] Public clearing endpoint → no subject_fingerprint
- [ ] Share link → no internal IDs
- [ ] Embed badge → no PII

### Free → Pro Upgrade Flow
- [ ] Hit goal limit → upgrade approval
- [ ] Hit browser limit → upgrade approval
- [ ] Approval copy correct (≤80/≤120/≤120)
- [ ] Redirect to billing works

### Mobile Resume Flow
- [ ] Browser task on mobile → continue_on_device
- [ ] Resume URL generated
- [ ] Handoff code valid
- [ ] Resume flow completes

### Share Link Inspection
- [ ] Share link generated
- [ ] Public page loads
- [ ] OG tags present
- [ ] No PII visible

### Strict Mode Activation
- [ ] First command success < 60% → strict mode
- [ ] Strict mode suggests connector first
- [ ] Strict mode prefers simple templates
- [ ] Metric recovers → strict mode disabled

### Health Endpoint Validation
- [ ] All metrics present
- [ ] Values reasonable
- [ ] No errors
- [ ] Response time < 500ms

---

## Launch Criteria

**All items above must be checked before launch.**

### Critical Metrics Targets:
- ✅ First command outcome (non-dead-end) ≥ 85%
- ✅ Time-to-first-outcome P95 < 60s
- ✅ 7-day retention ≥ 35%
- ✅ Share link usage ≥ 15%
- ✅ Authority compression activation ≥ 40%

### Safety Guarantees:
- ✅ No execution bypass
- ✅ No PII leaks
- ✅ No plan step leaks
- ✅ All execution through routeExecutionPlan()
- ✅ Guardian, budgets, scopes maintained

---

## Post-Launch Monitoring

Monitor for 24 hours:
- [ ] First command success rate
- [ ] Queue depth stability
- [ ] Error rates
- [ ] Load shed events
- [ ] Security events

---

**V11 is ready for launch when all items are checked.**
