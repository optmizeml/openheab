# Why It Won’t Do the Wrong Task Anymore

This document describes the guardrails added so that wrong-task behavior cannot happen silently.

## 1. Every user action → explicit, logged Intent

- **IntentEnvelope**: Every submission (chat, chip, widget, command, resume) is wrapped in an `IntentEnvelope` with:
  - `userText`, `normalizedText`, `source` (chat_input | chip | widget | command | resume_button)
  - `threadId`, `goalId`, `runId`, `uiContext`, `timestamp`, `clientActionId`
  - `confidenceDialSetting`, autopilot mode, `strictMode`
- **Persistence**: Every envelope is stored in the `intent_events` table for audit and repro.
- **Bug Bash**: `/dev/bug-bash` shows last router output, events, proof anchors, and widget click log; “Record Repro” exports a JSON bundle for regression tests.

## 2. Single source of truth per run

- A run is identified by **current thread + runId + goalId**. The execute API and execution stream use the same identifiers.
- Envelope validation rejects **STALE_CONTEXT** (widget/chip/command with a thread that doesn’t match) and **NOT_RESUMABLE** (runId provided but run not paused).

## 3. Widgets never act on stale context

- **Widget contract**: Each widget declares required context (thread/goal/run), action, and CONTENT vs EXECUTION.
- **Disable when missing**: e.g. Continue is disabled when there is no paused runId; Share when there is no goalId; tooltips explain why.
- **WidgetClickLog**: Every widget click is logged (widgetId, clientActionId, resolved thread/goal/run, timestamp); last 200 in localStorage and visible on `/dev/bug-bash`.

## 4. Server-side guardrails

- **Empty intent**: If `source !== chat_input` and `userText` is empty → **400**.
- **Stale context**: If source is widget/chip/command and `threadId` is not a valid goal for the user → **409 STALE_CONTEXT**.
- **Not resumable**: If `runId` is provided but the run is not paused → **409 NOT_RESUMABLE**.
- **Router consistency**: If router says domain=research/content but the generated plan contains email/calendar/execution actions → request is **blocked** and we respond with a clarification instead of executing.

## 5. Intent Diff in the UI

- After routing, a compact line is shown:
  - **You asked:** &lt;user message&gt;
  - **I understood:** &lt;mode&gt;
  - **Plan:** &lt;summary or “Executing now…”&gt;
- This makes mismatches visible and reduces “it did the wrong thing” feelings.

## 6. No mystery buttons

- Every actionable control has a **tooltip** and **aria-label**.
- **Stop all** shows a confirmation with the current running count before pausing.

## 7. Regression and consistency tests

- **User-reported regressions**: `tests/routing/user-reported-regressions.test.ts` holds a dataset (extendable from Bug Bash exports) and locks expected mode/domain.
- **Router consistency**: `lib/executeos/router-consistency.ts` checks domain vs plan and is used in the conversation handler before proceeding to execution.

---

**Known issues**: See launch docs for the current “KNOWN ISSUES = 0” section and ship checklist.
