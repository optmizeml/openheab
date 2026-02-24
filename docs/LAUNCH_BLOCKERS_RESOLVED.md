# Launch Blockers — What Was Broken and How It Was Fixed

This document records the issues identified in Phase 0 and the fixes applied so ship gates stay green and the app is launch-ready.

---

## 1. Blank / random pause UI

**Symptom:** UI “pauses randomly and shows nothing”; user sees no status.

**Root causes:**
- Stream disconnect could leave UI with no visible state if state was ever cleared on reconnect.
- No event within 300ms after submit could leave derived state as IDLE with nothing shown.
- No fallback when no events arrived for several seconds.

**Fixes applied:**
- **Single UI reducer** (`ui-reducer.ts`) as source of truth; stream reconnect **never** clears state—only appends events. `retryExecutionStream` only sets `stream_status: reconnecting` and reconnects; no reset of `intentReceipt` / `needsYou` / `planMismatch` / `approvalRequired`.
- **deriveUiState** shows “Handling…” when `loading` and no `execution_started` yet; “Planning…” once execution has started.
- **5s fallback:** If still loading and no events after 5s, show “Still connecting… Retry stream” banner with Retry button.
- **2s watchdog:** If execution stream is connected but no event received in 2s, set stream to offline and trigger retry so user sees “Stream: Offline” + Retry.
- **Stream status bar:** “Stream: Offline” with Retry when disconnected; never clear state on reconnect.
- **DEV debug panel:** Toggle shows `streamStatus`, `uiState`, `lastEventId`, `goalId`, `runId`, last 10 events for quick diagnosis.

**Files:** `lib/executeos/ui-state.ts`, `components/executeos/chat-interface.tsx`, `docs/BUGS_LAUNCH_BLOCKERS.md`.

---

## 2. Wrong-task execution

**Symptom:** User asks for X (e.g. send email) but system does Y (e.g. opens browser).

**Root causes:**
- Intent–plan drift: plan first step did not align with user intent (domain/parsedGoal).
- Need deterministic regression coverage so “find website” never runs email/calendar, “send email” never runs browser, etc.

**Fixes applied:**
- **Intent–plan lock** already used in `engine.ts` `executeGoalPipeline` before any step execution. On mismatch: `plan_mismatch` + `execution_paused` with 3–5 clarification options; no step loop.
- **Intent receipt for every message:** Conversation stream now emits `intent_receipt` for every user message (including content-only) with `parsedGoal`, `domain`, `mode`, `confidence`, `needsClarification`. Client handles `type: 'intent_receipt'` and dispatches to reducer so the “I understood” banner and lock always have server-backed data.
- **Regression suite expanded to 50 prompts:** `tests/trust/intent-plan-lock.regression-prompts.test.ts` — 50 intent/plan pairs where the lock must return `ok: false` (pause + clarify). Covers “find website” vs email/calendar, “send email” vs browser, “post on LinkedIn” vs draft email, calendar vs email, browser vs email/calendar, etc. All deterministic and fast.

**Files:** `app/api/conversation/stream/route.ts`, `components/executeos/chat-interface.tsx`, `tests/trust/intent-plan-lock.regression-prompts.test.ts`, `lib/executeos/intent-plan-lock.ts`, `lib/executeos/engine.ts`.

---

## 3. Widgets confusing / non-deterministic

**Symptom:** Chips or buttons do something unexpected (e.g. auto-submit in main chat).

**Verification (no code change needed):**
- **Main chat example chips:** In `chat-interface.tsx` they only call `onClick={() => setInput(example)}` — no submit. Correct.
- **Onboarding /onboarding/simple:** May submit on chip click as the only special case.
- **Approve / Continue / Stop:** Single POST per click; idempotency and pending flags prevent double actions. Widget contract tests in `tests/ui/widgets-deterministic.smoke.test.tsx` and approval flow in `tests/ui/approval-panel.flow.test.tsx`.

**Files:** `components/executeos/chat-interface.tsx`, `docs/BUGS_LAUNCH_BLOCKERS.md`.

---

## 4. Ship gates (CI)

**Requirement:** build, typecheck, lint, test:gate, test:ci:core must be green.

**Status:** All run and pass after the above changes. No weakening of TRUST or CI core tests. Intent-plan lock regression suite is part of CI core (via `run-ci-core.ts`); 50 regression prompts pass.

---

## Summary

| Blocker | Fix |
|--------|-----|
| Blank / pause UI | Reducer-only state; no reset on reconnect; “Handling…” / “Planning…”; 5s “Still connecting” + Retry; 2s watchdog; Stream: Offline + Retry; debug panel (DEV). |
| Wrong task | Intent receipt in stream for every message; intent–plan lock on all execution paths; 50 regression prompts (pause+clarify, never wrong-task execute). |
| Widgets | Chips set input only; Approve/Continue/Stop single POST; tests in place. |
| Gates | build, typecheck, lint, test:gate, test:ci:core green. |

These fixes are the minimum to remove the “cheap/broken” feel and keep the app deterministic and launch-ready. Further phases (open-world, builder, marketplace, observability) build on this baseline.
