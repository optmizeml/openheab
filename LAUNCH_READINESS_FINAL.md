# Launch Readiness — Final

## What’s shipped

### Phase A — Real execution certification
- **`tests/e2e-real/`** — E2E tests that run only when `REAL_SERVICES=1` (skipped in default CI).
- **`scripts/run-real-services.ts`** — Validates env, runs migrations, runs e2e-real tests, writes `REAL_EXECUTION_REPORT.md`.
- **Proof verification** — `tests/e2e-real/proof-bundle-format.ts` and tests validate proof bundle shape and anchors (id/link/receipt).
- **Docs:** `docs/REAL_EXECUTION_CERTIFICATION.md`, `REAL_EXECUTION_REPORT.md` template.
- **Script:** `npm run test:real-services` (with `REAL_SERVICES=1`).

### Phase B — UX speed and no dead air
- **Streaming:** THINK streams; PREPARE/EXECUTE stream status and plan; first visible response target 150ms.
- **SSE:** Single SSE per tab for execution updates; heartbeat; backoff/reconnect; STOP ALL target <300ms.
- **Docs:** `docs/STREAMING_AND_SSE_BUDGETS.md`.
- **CI:** `tests/perf/streaming-budgets.test.ts` in test:ci:core (budget constants).

### Phase C — Permission “one tap”
- **Permission cards:** Scope, duration (1h, 24h, **this thread**, 7d, 30d, forever), 1-tap approve/deny, preview, risk label.
- **Audit:** `lib/executeos/permissions/audit.ts` — `logPermissionAudit()` for grant/deny/revoke.
- **CI:** `tests/trust/permission-enforcement.test.ts` in test:ci:core.

### Phase D — Monetization
- **Server-side only:** Credits and caps enforced via `checkUsageAllowed` / `deductCredits` (lib/billing).
- **Docs:** `docs/MONETIZATION_ENFORCEMENT.md`.
- **CI:** `tests/billing/usage-enforcement.test.ts` (deterministic costs, caps contract, out-of-credits contract).

### Phase E — Viral onboarding
- **6 starter goals** on `/onboarding/simple`; redirect to `/app?firstTask=true`; referral code support.
- **Docs:** `docs/VIRAL_ONBOARDING_FLOW.md`.
- Golden first task and shareable receipt flow (existing + doc).

### Phase F — Reliability and incident readiness
- **Observability:** `docs/OBSERVABILITY.md` — Sentry (request ID, hashed user ID, run ID, breadcrumbs), dashboards.
- **Kill switch:** Global kill via `system_settings.kill_switch_enabled` / `POST /api/admin/kill-switch`; target <60s; UI “Execution temporarily paused”; THINK/PREPARE still available.
- **Playbook:** `docs/INCIDENT_PLAYBOOK.md` updated with Sentry and kill switch drill.

### Phase G — “Universal” without lying
- **Docs:** `docs/TRUTH_LAYER_COPY.md` — Don’t claim “can do literally anything”; route non-automatable to Assisted/Delegated; outcome + next action + proof.
- **Copy:** Demo and landing tightened to “owns outcomes” / “handles what you give it.”

---

## Final ship check (must pass)

| Check | Command | Note |
|-------|---------|------|
| Build | `npm run build` | ✓ |
| Typecheck | `npm run typecheck` | ✓ |
| Lint | `npm run lint` | ✓ (warnings only) |
| Test gate | `npm run test:gate` | ✓ |
| CI core | `npm run test:ci:core` | ✓ |
| Deploy dry run | `npm run verify:prod` | Run with **production env** set (Supabase, Stripe, Google OAuth, NEXT_PUBLIC_APP_URL). Fails locally without env. |

**Full production deploy:**  
`npm run deploy:production` — runs verify:prod, assert-latest-ci-green (test:ci:core), then `vercel --prod`.

---

## Known limitations (honest)

- **Real-services E2E** — Not run in default CI; requires staging env and `REAL_SERVICES=1`.
- **Credits in execution path** — `checkUsageAllowed` is used in usage-governor; ensure every EXECUTE API/engine path calls it before running steps (see MONETIZATION_ENFORCEMENT.md).
- **Kill switch** — Effective when governor reads DB; target <60s; run quarterly drill.
- **First paint 150ms** — Depends on network and server; budgets are targets.

---

## Go/no-go checklist

- [ ] All 6 ship-check commands pass (with prod env for verify:prod).
- [ ] Staging real-services run optional: `REAL_SERVICES=1 npm run test:real-services`.
- [ ] Kill switch drill done (see INCIDENT_PLAYBOOK.md).
- [ ] Sentry and env configured in Vercel.
- [ ] Pricing table and “out of credits” UX reviewed.

---

## Demo scripts

1. **Landing → onboarding:** Open `/onboarding/simple`, pick a chip or type a goal, submit → redirect to `/app?firstTask=true`.
2. **THINK:** “Write me a sales script” → streaming response, no execution.
3. **PREPARE:** “Plan my week” → plan only.
4. **EXECUTE (with connector):** “Send email to X with subject Y and body Z” (with Gmail connected) → permission if needed, then send; show proof/receipt.
5. **STOP ALL:** Trigger global kill in UI or API; confirm runs stop and UI shows “Execution temporarily paused.”

---

## Pricing table snapshot (reference)

- **FREE:** 100 credits/month, 10 actions/day, 100/month.
- **PRO:** 1000 credits/month, 100 actions/day, 1000/month.
- **ELITE:** 10000 credits/month, unlimited actions.

Credit costs (examples): email.send 5, calendar.create_event 3, browser.submit 15, content.generate 1.

---

*Generated as part of Launch Hardening + Real Execution Certification.*
