# Execution Feedback Model

**Purpose:** Make execution feel instant, predictable, and dependable so users trust the system after the first few tasks. We fix **perception** of execution, not execution power.

Aligned with `docs/SYSTEM_CONSTITUTION.md`: reliability > capability; no blank UI; no fake completion; one sentence, one next step.

---

## 3-Layer Feedback Loop

### Layer 1 — Immediate Intent Lock (0–200ms)

After the user submits any request, the UI must show **immediately** (before planning completes):

**"I understand. I'm going to: [intent summary]"**

- **Source:** Intent receipt from action selector; do not wait for the planner.
- **Implementation:** Conversation stream sends `intent_receipt` as the first data message (with `parsedGoal` = user message). Client already dispatches a local intent receipt on submit. Banner copy: "I understand. I'm going to:" (not "I understood this as:").
- **Rule:** Never show a blank UI after submit.

### Layer 2 — Visible Work (every 1–2 seconds)

While executing, the UI must update continuously with **human-readable progress**. Generic "Working…" is replaced by structured updates:

| Context   | Examples |
|----------|----------|
| Research | "Looking for sources." |
| Browser  | "Opening page." → "Reading content." → "Extracting info." |
| Content  | "Drafting." → "Refining." |
| Send     | "Preparing." → "Sending." → "Confirming." |

**Rules:**

- Update at least every 2s (execution stream heartbeat every 2s; stall guard if no event).
- Never repeat the same message for more than 6s (stall hint rotates; duplicate guard).
- Must feel alive (event-to-message mapping in `lib/executeos/execution-feedback-messages.ts`).

**Implementation:** `getProgressMessageForEvent(event)` maps event kind + data to friendly text. Used in chat-interface when converting execution events to chat messages. `plan_step_started`, `execution_preview`, `info`, `plan_step_completed` use this mapping.

### Layer 3 — Trust Closure (Completion)

Completion must feel **final and verifiable**. Standard block (no variability):

- **Done ✔**
- **What happened:** [summary]
- **Proof:** [anchors or "See steps above"]
- **Next step:** [suggested action or "You're all set"]

**Implementation:** `getCompletionBlock(event)` in `execution-feedback-messages.ts`. `execution_completed` events are rendered with this structure in the chat receipt.

---

## Execution Stall Guard

If there is **no new execution event** (and no heartbeat) for:

- **3 seconds** → Show progress hint: *"Still working — this part takes a moment."*
- **8+ seconds** → Explain: *"Still working — waiting on the next step."* (or current step when available)

This is **communication logic**, not retry logic. Implemented client-side: interval checks `lastExecutionEventTimeRef`; when quiet &gt; 3s, inject a progress message (with 6s dedupe). Heartbeats from the execution stream also update the last-activity time so we do not show a stall hint when the stream is healthy.

---

## Planning Speed Perception

Planning that takes longer than ~700ms must not feel slow:

- **Immediate** intent summary (Layer 1).
- Then streaming plan steps when in PREPARE mode.
- Never wait for the full plan before showing feedback.

---

## Clarify / Confidence Behavior

When confidence is below threshold, the system asks for clarification **before** execution. The user must never feel misunderstood silently:

- **Show interpreted intent first** (Layer 1 banner).
- **Then** ask for correction (clarification question + options).

So the order is: intent receipt → (if needed) clarification. Refined intent receipt (domain, mode) is sent after the router when available.

---

## Trust Killers (Removed or Avoided)

- No UI state where nothing changes for &gt; 3 seconds (stall guard + heartbeat).
- No pause without reason + action (existing pause reasons and CTAs unchanged).
- No connector request before the necessary step (JIT connectors).
- No "thinking" phrasing (e.g. "Thinking" → "On it" in responsibility header).
- No ambiguous completion message (standard Done/What/Proof/Next block).
- No duplicate conflicting messages (stall hint dedupe; single intent receipt source).

---

## Files

- **Feedback messages:** `lib/executeos/execution-feedback-messages.ts` — `getProgressMessageForEvent`, `getCompletionBlock`, `getStallHint`, stall constants.
- **Stream:** `app/api/conversation/stream/route.ts` — immediate `intent_receipt`; refined receipt after router.
- **UI:** `components/executeos/chat-interface.tsx` — intent receipt handling, `convertEventToChatMessage` using feedback helpers, stall guard interval, completion block in receipt.
- **Banner:** `components/executeos/intent-receipt-banner.tsx` — "I understand. I'm going to:"
- **Header:** `components/executeos/responsibility-header.tsx` — "On it" instead of "Thinking".

---

## Verification (Tests)

Tests enforce:

1. UI never blank after submit (intent receipt or status shown immediately).
2. Progress updates at least every 2s during run (heartbeat + stall guard contract).
3. Completion always has Done + What happened + Proof (completion block structure).
4. Connector pause shows reason + action (existing execution_paused contract).
5. No duplicate status message for the same content &gt; 6s (stall hint dedupe).

See `tests/ui/execution-feedback-model.test.ts` (or equivalent in CI core).
