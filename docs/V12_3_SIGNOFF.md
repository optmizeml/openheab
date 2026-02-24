# V12.3 — Final Launch Sign-Off

Production readiness verification and release freeze. No secrets in this doc.

---

## Phase A — Staging Signals

- [ ] **NEXT_PUBLIC_APP_URL** — Points to staging
- [ ] **CRON_SECRET** — Set in staging
- [ ] **Service role Supabase key** — Server-only in staging
- [ ] **Staging org** — Solo org with ≥1 connected system (billing/inbox/support); orgId used only in script runtime, never printed

---

## Phase B — Chaos Surge

- [ ] Run: `npx tsx scripts/v12_3-chaos-surge.ts --baseUrl=<STAGING> --runs=2000`
- [ ] Report exists: `artifacts/v12_3-chaos-report.json`
- [ ] `verifyChaosReportV12_3(report)` passes (≥92% non-dead-end, no response leak)
- [ ] No org IDs, tokens, or URLs with paths in report

---

## Phase C — Health Endpoint

- [ ] **GET /api/internal/health/v11** returns JSON with:
  - `strict_mode_status`
  - `circuit_breakers_open`
  - `template_disabled_count`
  - `autofill_success_rate`
  - `system_autodetect_success_rate`
  - `first_command_non_dead_end_rate`
  - `queue_depth` (aggregate only; no org IDs)

---

## Phase D — Public Proof Page

- [ ] **Valid:** `/public/v/<known executionEventId>` renders:
  - One-sentence statement
  - Drift/policy/reliance pills (if present)
  - Stability score (if present)
  - Copy reference `executionos://ref/...`
  - No org_id, internal IDs, execution plane details, plan steps
- [ ] **Malformed:** `/public/v/not-a-real-id` returns 404 and does not leak

---

## Phase E — Lighthouse + Mobile UX

### Lighthouse (run against deployed staging)

| Page | Performance (mobile) | Accessibility | Best Practices | SEO (public) |
|------|----------------------|---------------|----------------|---------------|
| /public/landing | ≥90 | ≥95 | ≥95 | ≥90 |
| /app/operator | ≥90 | ≥95 | ≥95 | — |
| /app/approvals | ≥90 | ≥95 | ≥95 | — |

Fixes allowed only: image sizing, font loading, layout shift, unnecessary client JS, hydration warnings. No new libraries.

### Mobile UX checklist (manual)

- [ ] Operator command bar visible without scroll
- [ ] System picker max 3 options, finger-friendly
- [ ] Approval cards readable, 1 primary action
- [ ] No long paragraphs
- [ ] No technical wording
- [ ] No console errors

---

## Sign-Off Result

- [ ] All v12_3 tests pass
- [ ] Chaos surge report meets thresholds
- [ ] Lighthouse targets met (or documented exceptions)
- [ ] No console errors
- [ ] Document results below (no secrets)

**Lighthouse results:** _Fill after run_

**Mobile UX notes:** _Fill after check_

**Date:** _____________
