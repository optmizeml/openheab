# ExecuteOS production finish summary

**Generated**: From Phase 0–8 production hardening. This doc is canonical for what shipped, what’s real, and what’s gated.

## What shipped

- **Phase 0 — Repro/instrumentation**: UI Diagnostics (`?debug=1` or `NEXT_PUBLIC_UI_DIAGNOSTICS=1`), event-level tracing (id, kind, created_at, runId, goalId), watchdogs (1200ms “Still connecting”, 2s offline reconnect), reducer as single source of truth.
- **Phase 1 — Intent→action→plan lock**: intent_receipt + action_selected for every message; assertIntentPlanLock on initial and **resume** paths; execution_preview before first step; 100+ prompt regression suite (`tests/trust/action-selector.regression-100.test.ts`).
- **Phase 2 — Widgets/CTAs**: Deterministic widget tests (chips, approve, continue, retry, stop all, Open Settings → Browser); Needs-you single primary CTA; pair_browser “Open Settings → Browser” + “Pairing takes ~15 seconds”; no “Handle it” in widget labels.
- **Phase 3 — Browser**: Health route never 500; browser-smoke and introspection-durable e2e-real tests (run with `REAL_SERVICES=1`); introspection request DB and runner; proof anchors (finalUrl + screenshot/dom).
- **Phase 4 — Identity/permissions**: CHOOSE_REQUIRED when multiple identities; permissions bind identity_id; browser session/task bind identity_id; tests in `permission-binds-identity.test.ts` and `identity-selection.required.test.ts`.
- **Phase 5 — Capability registry**: Contract test for id/description/riskLevel; planner capability list from registry (cached); CI core includes action-selector regression and capability-registry contract.
- **Phase 6 — Receipts + proof + recovery**: COMPLETED state receipt summary + proof anchors test; ERROR/NEEDS_YOU recovery steps and Export trace; trace no secrets (trust tests).
- **Phase 7 — Launch hardening**: verify-prod-env (DB + check_applied_migrations); launch:staging → deploy, REAL_SERVICES, proof pack, smoke, STAGING_OK.md; launch:prod → NEXT_PUBLIC_APP_URL required, deploy, smoke, proof pack, LAUNCH_OK.md.
- **Phase 8 — Docs**: INVESTOR_DEMO.md canonical; GO_LIVE_CHECKLIST.md with env and command order; “How to verify proof anchors” (Gmail/Calendar/Billing); RUNBOOK kill switch and rollback; KNOWN_LIMITS.md; this summary.

## What’s real (no fake execution)

- **Content ≠ execution**: Content tasks never call execution APIs.
- **Intent–plan lock**: Mismatch → pause + plan_mismatch options; no execution.
- **Approvals**: High-risk (browser/payment/irreversible) require approval even in Execute mode.
- **Proof**: “Executed” only when native or browser has minimum proof anchors; otherwise not executed.
- **Needs-you**: One primary CTA; clear recovery steps; resume is idempotent (Idempotency-Key).
- **Stream resilience**: SSE reconnect with Last-Event-ID; offline banner + Retry; no state reset.
- **Identity**: Permissions and browser sessions bind identity_id; multiple identities → CHOOSE_REQUIRED.

## Ship gates (must stay green)

- `npm run typecheck`
- `npm run lint` (warnings ok; errors not ok)
- `npm run build`
- `npm run test:gate`
- `npm run test:ci:core`

Additional:

- `REAL_SERVICES=1 npm run launch:staging` → produces **STAGING_OK.md**
- `LAUNCH_REQUIRE_PROOF=1 npm run proof:pack` → succeeds with anchors
- `npm run launch:prod` → produces **LAUNCH_OK.md**

## Where proof anchors are

- **Runtime**: Stored in run events (kind `proof`), step_contract.requiredProof, and terminalSnapshot.proofAnchors.
- **Export**: `PROOF_PACK.md` (from `npm run proof:pack`); share proof page and trace export (JSON with step_contract and proof; no secrets).
- **Verification**: See “How to verify proof anchors” in GO_LIVE_CHECKLIST.md (Gmail messageId, Calendar eventId, Stripe/billing IDs).

## Exact next commands (deploy)

**Staging**

```bash
# Set staging env (NEXT_PUBLIC_APP_URL, REAL_TEST_*, STRIPE_*, etc.)
npm run verify:prod-env
npm run test:gate
npm run test:ci:core
REAL_SERVICES=1 npm run launch:staging
# → STAGING_OK.md; PROOF_PACK.md with anchors
```

**Production**

```bash
# Set NEXT_PUBLIC_APP_URL to production URL
npm run launch:prod
# → LAUNCH_OK.md (fails without proof when LAUNCH_REQUIRE_PROOF=1)
```

## Honest limitations (short)

- **Browser**: Requires paired browser extension; CAPTCHA/2FA and some sites need manual step + Continue.
- **Real-services proof**: Staging/prod proof pack requires real Gmail/Calendar/Stripe test config; without them, proof pack has no anchors and launch:prod can fail when LAUNCH_REQUIRE_PROOF=1.
- **Introspection**: Durable DB request + poll; if user never opens the page, step can expire and fall back to human_takeover.
- **Rate limits**: Per plan (see KNOWN_LIMITS.md); connector and API limits apply.
