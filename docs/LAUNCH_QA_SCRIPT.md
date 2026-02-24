# Launch QA Script

Manual end-to-end QA to run before launch and after deploy. Pass = ready for production.

## Pre-requisites

- App running (e.g. `npm run dev` or production URL)
- Test user with OAuth connected (e.g. Google)
- Safe test account for one real send (e.g. Gmail)

---

## 1. Health & config

- [ ] **Healthz** — `GET /api/healthz` returns 200 in &lt;2s
- [ ] **Env** — `npm run verify:prod` passes (required env, migrations, Stripe webhook, health route)

---

## 2. Auth & billing

- [ ] **OAuth connect** — Sign in with Google (or configured provider) works; redirect back to app
- [ ] **Stripe** — Upgrade/billing page loads; webhook endpoint configured and reachable (Stripe Dashboard → Webhooks)

---

## 3. TRUST & execution

- [ ] **No execution in THINK/PREPARE** — In think/prepare mode, no real execution runs; only after explicit EXECUTE
- [ ] **STOP ALL** — Trigger “stop all” from UI or API; confirm executions stop promptly
- [ ] **Proof / honesty** — After an execution that sends email, proof or outcome is visible (e.g. proof bundle or “sent” state)

---

## 4. “Holy shit” path (first task)

- [ ] **Onboarding / first task** — New user can complete one task that produces a real outcome (e.g. one email sent to a safe test address)
- [ ] **Contract + proof** — Outcome is clear (e.g. “Email sent to X”); proof or receipt available where implemented

---

## 5. UX quick check

- [ ] **PREPARE + EXECUTE** — Status or streaming appears within ~150ms of EXECUTE
- [ ] **No queue in THINK/PREPARE** — Queue-style UI does not appear in think/prepare; only in execute where appropriate
- [ ] **Permission cards** — Scope and duration clear; one-tap accept where implemented
- [ ] **No internal jargon** — User-facing copy has no internal terms (e.g. “EXECUTE intent”, “governor”)

---

## 6. Incidents & kill switch

- [ ] **Kill switch** — Toggle or API enables kill switch; execution routes return 503
- [ ] **Incidents** — `/dev/incidents` (or admin incident page) loads and shows state
- [ ] **Rollback** — `docs/INCIDENT_PLAYBOOK.md` steps followed once in staging/pre-prod (vercel rollback or promote previous)

---

## Sign-off

- [ ] All items above passed
- [ ] One real Gmail send + proof in safe test account verified

**Date:** _______________  
**Tester:** _______________
