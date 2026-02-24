# Speed to First Output

**Goal:** Make ExecuteOS feel instant and premium. Enforce a strict time budget and ensure the system produces a concrete artifact fast.

We already have: intent receipt immediately, progress mapping + heartbeat, stall guard, responsibility confirmation. This document adds the **First Concrete Output** contract.

---

## Performance contract (runtime-enforced)

- **T+0–300ms:** Show intent receipt (already implemented).
- **T+0–1500ms:** The system must show at least one of:
  - **(A)** A plan preview (2–5 bullet steps), or  
  - **(B)** The first draft artifact (e.g. first chunk of content), or  
  - **(C)** A single clarify question with options.  
- If none of (A)/(B)/(C) has been sent by **1500ms**, the server sends an explicit status message:  
  *"Still working — generating the plan"*  
  so the UI is never blank and never silently waiting.

Implementation: in the conversation stream, a `deadlineTimer` fires at 1500ms. If `firstConcreteState.sent` is still false, we enqueue that status. When we send clarification, `plan_preview`, or `first_draft`, we set `firstConcreteState.sent = true` and clear the timer.

---

## Fast plan preview

- **Event:** `plan_preview`
- Emitted after router output and action selection, for PREPARE and EXECUTE modes.
- Payload: `{ steps: string[] }` with 2–5 bullet steps derived from action + intent.
- **Not a new planner.** It is a minimal preview from existing action + intent + capability hints.
- **Deterministic and safe.** No execution is triggered. Implemented in `lib/executeos/fast-plan-preview.ts` (`buildFastPlanPreview(message, selectedAction, mode)`).

---

## Draft-first for content actions

- For **content** actions (email draft, script, agenda, plan week, notes→actions), the stream sends a **first draft** quickly.
- **Event:** `first_draft` with `{ draft: string }` (non-empty when content exists).
- Sent at the same time as the first `content_chunk` in THINK mode so the UI can show something within the 1.5s budget.
- If the full draft takes longer, the first chunk is sent as `first_draft` and then refinements continue via `content_chunk` streaming.

---

## Never block completion on side calls

- `/api/responsibility/summary` is called fire-and-forget from the client (e.g. `fetch(...).catch(() => {})`).
- Failures must not affect the UI or block the stream.

---

## Event kinds

- **`plan_preview`** and **`first_draft`** are canonical event types (in `EventKindCanonical`).
- Used in the conversation stream only; no new state machine or DB schema required.

---

## Verification (tests)

- **Contract:** Within 1500ms (simulated or logic), the system emits one of: `plan_preview`, `clarification`, or `first_draft` (or the fallback status).
- **No blank UI:** Invariant preserved by the deadline message.
- **plan_preview never triggers execution:** It is a display-only event; execution is triggered only by existing flows (e.g. approval → createGoalFromIntent).
- **Draft-first:** When THINK returns content, `first_draft` is sent with a non-empty `draft` string.

---

## Files

- **Stream:** `app/api/conversation/stream/route.ts` — deadline timer, `plan_preview` and `first_draft` emission, timer cleanup.
- **Fast preview:** `lib/executeos/fast-plan-preview.ts` — `buildFastPlanPreview(message, selectedAction, mode)`.
- **Canonical types:** `lib/executeos/types/canonical.ts` — `plan_preview`, `first_draft`.
- **Client:** `components/executeos/chat-interface.tsx` — handles `plan_preview` and `first_draft` to update progress/draft UI.
