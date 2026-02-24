# Bugs & Launch Blockers — Baseline + Reproduction

**Phase 0 completed:** Baseline gates run; root causes identified from code and UI flow.

---

## 0.1 Baseline Gate Results (Phase 0)

| Gate | Result | Notes |
|------|--------|--------|
| `npm run build` | ✅ PASS | ESLint warnings (react-hooks/exhaustive-deps); Database: FAILED at build (expected without DB) |
| `npm run typecheck` | ✅ PASS | |
| `npm run lint` | ✅ PASS | Warnings only |
| `npm run test:gate` | ✅ PASS | 13 files |
| `npm run test:ci:core` | ✅ PASS | |

---

## User Complaints → Root Cause Mapping

### 1. "Pauses randomly and shows nothing"

**Symptom:** UI goes blank or appears stuck with no visible state.

**Root causes (from code):**
- **Stream disconnect:** When SSE execution stream drops, `streamStatus` becomes `offline`. If client ever cleared reducer state on reconnect, UI would blank. **Mitigation in place:** Reconnect only appends events; no reset (see chat-interface.tsx retryExecutionStream).
- **No event within 300ms:** If conversation stream is slow to send first status, or execution stream never sends an event, derived state can stay IDLE or show nothing. **Mitigation in place:** "Handling…" from deriveUiState when `loading` and no `execution_started`; 5s "Still connecting… Retry stream" banner; 2s watchdog to mark stream offline and retry.
- **Debug panel:** DEV-only panel shows `streamStatus`, `uiState`, `lastEventId`, `goalId`, `runId`, last 10 events. Use to confirm transitions.

**Reproduction steps:**
1. Open `/app`, submit a task (e.g. "Find a quick win").
2. Observe: within 300ms either "Handling…" or "Planning…" or "Stream: Connected" should appear.
3. If stream disconnects: "Stream: Offline" + Retry must appear; state (intent receipt, needsYou, planMismatch) must NOT clear.
4. If no event in 5s: "Still connecting… Retry stream" banner with Retry.

---

### 2. "Not executing the right task"

**Symptom:** User asks for X (e.g. send email) but system does Y (e.g. opens browser).

**Root causes:**
- **Intent–plan drift:** Plan first step does not align with intent (domain/parsedGoal). **Mitigation:** intent-plan-lock in engine (assertIntentPlanLock) before step execution; on mismatch emits `plan_mismatch` / `execution_paused` with options; no step loop.
- **Router misclassification:** Router returns wrong mode/domain. Intent receipt is emitted in engine with `domain`, `parsedGoal`, `executionMode`; lock uses intentReceipt.domain + parsedGoal vs plan first step.
- **Content-only executed:** CONTENT ≠ EXECUTION law: content-only requests must not execute. Router should return THINK/PREPARE for content-only; EXECUTE only for actionable tasks.

**Reproduction steps:**
1. Submit "find website" → must NOT run email/calendar (task-type-gate-paths).
2. Submit "send email to X" → must NOT run browser for "find website".
3. Submit "post on LinkedIn" → must NOT run "draft email".
4. Check debug panel: intent receipt domain vs plan first step; if mismatch, CLARIFY_INTENT panel with options must show.

---

### 3. "Widgets don't make sense when pressed"

**Symptom:** Chips or buttons do something unexpected (e.g. auto-submit, double submit).

**Root causes (from code):**
- **Main chat chips:** In chat-interface.tsx the example chips call `onClick={() => setInput(example)}` only — no submit. **Correct:** set input only.
- **Onboarding/simple:** May intentionally submit on chip click (special-case only).
- **Approve:** Must trigger one POST /api/execution/approve (idempotency). **Check:** approval panel → single approve flow.
- **Continue:** Must trigger one POST /api/execution/resume with Idempotency-Key. **Check:** needs-you panel → single continue.
- **Stop All:** Single stop endpoint. **Check:** global kill switch.
- **Explain:** Toggle panel only; no fetch.

**Reproduction steps:**
1. Main app: click example chip → input should be filled only; no automatic submit.
2. Onboarding /onboarding/simple: click suggested task → may submit (allowed).
3. When APPROVAL_REQUIRED: click "Approve & Execute" once → one request; button disabled while pending.
4. When NEEDS_YOU: click "Continue" once → one request; button disabled while pending.

---

## Verification Checklist (Debug Panel)

When reproducing, use DEV "Show Debug" and confirm:

- **streamStatus:** `''` | `connected` | `reconnecting` | `offline` — transitions on connect/disconnect/retry.
- **uiState:** One of IDLE, PLANNING, APPROVAL_REQUIRED, EXECUTING, NEEDS_YOU, CLARIFY_INTENT, COMPLETED, ERROR.
- **lastEventId:** Set when execution stream sends event with `id` (for resume).
- **goalId / runId:** Set when execution starts; persist across reconnect.
- **last 10 events:** intent_receipt, execution_started, user_input_requested, execution_paused, plan_mismatch, etc. — no unexpected clears.

---

## Fixes Already in Place (Pre-Phase 1)

- UI reducer as single source of truth (intentReceipt, approvalRequired, needsYou, planMismatch, streamStatus, events, etc.).
- Stream reconnect does not clear state; only appends.
- "Handling…" / "Planning…" from deriveUiState when loading.
- 5s "Still connecting… Retry stream" banner; 2s watchdog for execution stream.
- "Stream: Offline" + Retry in stream status bar.
- Main chat chips: setInput only.
- intent-plan-lock used in engine executeGoalPipeline; plan_mismatch + execution_paused on mismatch with options.
- CI core includes intent-plan-lock tests (never-executes-on-mismatch, regression-prompts).

---

## Next Steps (Phases 1–8)

1. **Phase 1:** Ensure intent_receipt for every message (including content-only) with structured fields; verify lock on all entrypoints; high-risk approval; remove fake completes.
2. **Phase 2:** Full reducer adoption; widget contract tests; needs-you copy; "I understood" banner visibility.
3. **Phase 3:** Open-world planning; capability resolution; browser proof; resume loop; browser health.
4. **Phase 4:** Builder + Skill Studio + Marketplace (data model, UI, execution integration).
5. **Phase 5:** Connector packs (Google, Microsoft, Stripe, Slack, Notion, Shopify).
6. **Phase 6:** Observability (Sentry, trace, proof share).
7. **Phase 7:** Launch gates, staging cert, prod launch, LAUNCH_OK.md.
8. **Phase 8:** Polish (microcopy, performance, safety).
