# AUTONOMOUS OPERATOR CORE

## Objective

Make ExecutionOS operate external software reliably without human supervision. Transition from **task execution** to **outcome ownership**. The system guarantees that a real-world state stays true even if environments change.

## Global Rules

1. Never trust a single execution attempt  
2. Never trust UI success alone  
3. Never rely on fixed selectors  
4. Never end responsibility after a run  
5. Every outcome must be re-provable  
6. Every failure becomes a persistent case  
7. The system must degrade gracefully, not stop  

## Core Architecture

**Responsibility Loop:** Responsibility → Attempts → Verification → Monitoring → Recovery → Maintained Reality  

A run ending does **not** end responsibility.

---

## Layer 1 — Access Engine (Login Intelligence)

Domain-aware authentication. Never hardcode login flows.

**Models:** `DomainAccessProfile`, `SessionVault`, `LoginStrategy` (see migration `128_autonomous_operator_core.sql`).

**Behavior:**
1. Attempt session reuse (SessionVault).
2. If invalid → choose best known strategy (LoginStrategy by success rate).
3. If unknown → explore login entry points.
4. Classify auth type and record successful strategy.

**Implementation:** `lib/autonomous/access-engine.ts` — `decideAccess()`, `recordSuccessfulStrategy()`, `recordFailurePattern()`.

### MFA Handling — ChallengeResolver

**Challenge types:** email_code, sms_otp, authenticator, confirmation_prompt, captcha, unusual_activity.

**Rules:** If resolvable automatically → solve. If human input required → request minimal input, then resume. Never abort execution due to MFA.

**Implementation:** `lib/autonomous/challenge-resolver.ts` — `getOrCreateChallenge()`, `resolveChallenge()`, `markChallengeResolved()`, `markHumanInputRequired()`.

---

## Layer 2 — Action Engine (Multi-Path Execution)

Replace single playbook with multi-strategy execution.

**ActionPlan:** goal, expected_state_change, reversible, strategies[], verification_methods[], fallback_tree.

**Strategy types:** direct_navigation, settings_search, site_search, url_guess, historical_path, support_contact.

**Algorithm:** For each strategy → attempt → if progress continue, else next strategy.

**Implementation:** `lib/autonomous/action-engine.ts` — `generateActionPlan()`, `getActionPlanByRunId()`, `selectNextStrategy()`, `recordStrategyAttempt()`.

### Selector System (Anti-Fragile)

**ElementTarget:** visual_label, surrounding_text, relative_position, historical_match, role_prediction. Use ranking confidence instead of exact match. UI redesigns must not break execution.

**Implementation:** `lib/autonomous/selector-resilience.ts` — `rankElementCandidates()`, `recordElementTarget()`, `getElementTargetsForDomain()`.

---

## Layer 3 — Verification Engine (Truth System)

A task is never complete without independent verification.

**VerificationSources:** interface_state, confirmation_message, email_received, future_state_check, counterparty_ack, document_proof.

**Rule:** At least **2 independent confirmations** must agree. If disagreement → mark **UNCERTAIN** and continue recovery. Never mark success from UI alone.

**Implementation:** `lib/autonomous/verification-engine.ts` — `createVerificationReport()`, `isOutcomeConfirmed()`, `isOutcomeUncertain()`.

---

## Layer 4 — Recovery Engine (Outcome Ownership)

**PersistentCase:** responsibilityId, goalId, runId, target_state, current_state, status, attempts[], next_retry_at, confidence.

A case remains open until real-world state is confirmed true. Failures do not end execution.

**Retry ladder:** retry_immediate → retry_delayed → alternate_path → support_contact → scheduled_recheck → future_event_verification.

**Implementation:** `lib/autonomous/recovery-engine.ts` — `getOrCreatePersistentCase()`, `recordCaseAttempt()`, `markCaseMaintained()`, `getCasesDueForRetry()`.

---

## Monitoring (Reality Maintenance)

After success: schedule periodic re-verification. If state reverts → reopen case automatically.

**Implementation:** `lib/autonomous/re-verification-monitor.ts` — `scheduleReVerification()`, `getSchedulesDueForCheck()`, `recordReVerificationCheck()`, `runReVerificationMonitor()`.

**CRON:** `GET /api/cron/autonomous-operator` — processes re-verification schedules and exposes cases due for retry (actual retry execution can be driven by scheduler or existing pipeline).

---

## Integration with Execution Layer

**On run completion (COMPLETE / COMPLETE_WITH_PROOF):**  
`lib/autonomous/integration.ts` — `onRunCompletion()`. Builds verification sources from proof + interface state; creates persistent case and verification report; only marks case **maintained** when ≥2 sources agree; schedules re-verification when maintained.

**On run failure:**  
`onRunFailure()` creates/updates persistent case and records attempt; retry ladder sets `next_retry_at` and escalation type.

**Engine hooks:**  
- `lib/executeos/engine.ts`: after setting terminal to COMPLETE/COMPLETE_WITH_PROOF, calls `onRunCompletion()`. In pipeline `.catch()`, calls `onRunFailure()`.

---

## Safety Rules (Pre-Irreversible Action)

1. Predict impact  
2. Require high confidence OR approval  
3. Store undo path  
4. Verify after change  
5. Re-verify later  

(Enforced by existing policy/approval and proof layers; autonomous operator adds verification and re-verification.)

---

## Event Model Change

**Old:** Run → Completed (terminal).  
**New:** Responsibility → MaintainedState (case maintained + re-verification scheduled).

The existing run/goal terminal events remain for UI and product behavior. The autonomous operator adds a parallel notion: **maintained reality** only when verification report has ≥2 agreeing sources and re-verification is scheduled.

---

## Database

Migration: `supabase/migrations/128_autonomous_operator_core.sql`.

Tables: domain_access_profiles, session_vaults, login_strategies, challenge_resolver_state, action_plans, element_targets, persistent_cases, case_attempts, case_escalations, verification_reports, verification_sources, re_verification_schedules.

---

## Definition of Completion

Implementation is correct when: **A website redesign, session expiration, or delayed confirmation does not require user intervention and the system eventually resolves the responsibility automatically** (via persistent case, retry ladder, re-verification, and 2-source verification).
