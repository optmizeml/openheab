# Jarvis Feel Checklist

Product behaviors for "Responsibility OS" (Jarvis-like) without lying.

---

## A) Universal Permission Cards

- [ ] Every EXECUTE attempt that needs access shows a **single permission card**
- [ ] Card shows: **what it needs** (plain English), **scope** (this thread / 1 hour / always), **accounts it will use**
- [ ] **1-tap Approve / Deny**
- [ ] Permission grants + audit trail stored (see `lib/executeos/permissions/audit.ts`)

**Implementation:** `components/executeos/permission-card.tsx`, permission-engine, permissions/audit.

---

## B) Universal Web Skill Library

- [ ] Composable skills in `lib/browser/skills/`: login, search, fillForm, checkout, upload, scrape
- [ ] Each skill returns **proof anchors** (screenshots, URLs, extracted IDs)
- [ ] **SKILL_RECORDER:** when a browser flow succeeds, store a replayable "skill recipe" keyed by domain + intent

**Implementation:** `lib/browser/skills/` (types, index, skill-recorder). Browser operator uses these for proof capture.

---

## C) Outcome Ownership Loop

- [ ] Every task ends with: **Done definition** (what success means), **What was completed** (with proof), **What still needs you** (if any), **Next action queued** (optional)
- [ ] For CAPTCHA/2FA or user-only steps: switch to **"Needs you"** state with a single action request
- [ ] Never claim success without proof anchors

**Implementation:** `lib/executeos/outcome-contracts.ts`, completion-guarantee, universal-completion.

---

## D) Streaming Everywhere

- [ ] **PREPARE** and **EXECUTE** stream status updates (not just THINK)
- [ ] **First token < 250ms** perceived (send immediate "Starting…" or "I'm on it" event)

**Implementation:** `app/api/conversation/stream/route.ts`, streaming budgets in `docs/STREAMING_AND_SSE_BUDGETS.md`.

---

## E) Speed / Cost Controls

- [ ] Router fast path: **1 model call** for THINK where possible
- [ ] Cache: router/planner dedupe on repeated prompts (where implemented)
- [ ] Backoff + retries + circuit breaker for external calls

**Implementation:** Model router, reliability modules, execution governor.

---

## CI Core Tests (must pass)

- [ ] Permission card appears when needed (permission-enforcement / consent flow)
- [ ] Browser operator used as fallback (fallback-ladder, capability-resolution)
- [ ] Proof bundle always produced for actions (execution/proof-required, proof-bundle-format)
- [ ] "Needs you" for CAPTCHA/2FA (documented; optional test for needsUserAction)
- [ ] STOP ALL halts browser steps + queue (execution-governor, global-kill)

**Tests:** `tests/trust/permission-enforcement.test.ts`, `tests/execution/proof-required.test.ts`, `tests/e2e-real/proof-bundle-format.test.ts`, `tests/trust/execution-governor.test.ts`, fallback/capability tests.

---

## Non-negotiables

- No illegal/copyright-infringing workflows (no piracy, DRM bypass, credential theft)
- Execution only with explicit user permission + scopes
- Never claim success without proof anchors
- STOP ALL must instantly stop
