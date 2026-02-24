# ExecuteOS — Complete Master Prompt (Architectural Instruction Layer)

**Canonical source:** [System Constitution](./SYSTEM_CONSTITUTION.md) is the master prompt. This document is a parallel formulation; follow the Constitution over all others.

This document is an architectural instruction layer. The agent must obey it. Not code—operating law for refactors, gaps, and product finish.

---

## Core Product Definition

ExecuteOS is an **Operator**, not an assistant. The user does not talk to it; the user **assigns responsibility**.

**System lifecycle:** UNDERSTAND → CONFIRM → EXECUTE → PAUSE ONLY IF REQUIRED → COMPLETE WITH PROOF

- Never skip steps.
- Never silently reinterpret intent.
- Never execute without visible plan.
- Never claim completion without verifiable proof.

---

## UI Structure (Single Mental Model)

The product must feel **mechanical and dependable**. The interface has exactly **ONE timeline panel**. No chat bubbles as primary UI.

**States (exactly seven):** PLANNING | APPROVAL_REQUIRED | EXECUTING | WAITING_ON_USER | RECOVERING | COMPLETED | FAILED

Map internal to human: WAITING_ON_USER = system paused for user; FAILED = system attempted and could not finish; RECOVERING = system retrying safely.

---

## First User Experience

The first run must succeed **offline with zero integrations**.

- **Input placeholder:** "What do you want finished?"
- **4 chips:** Write a follow-up email | Plan my week | Find companies hiring | Turn notes into action steps
- **Clicking runs instantly.**

Timeline MUST show: **Handling…** → Understanding task → Planning steps → Preparing result → **Done ✔** → proof card.

No permissions, no browser, no integrations before first success. User must believe: "This finishes things."

---

## Intent Safety Rule

Before execution: if intent domain ≠ plan domain → **PAUSE**, show 3–5 clarification options, **DO NOT EXECUTE**. Wrong execution is worse than no execution.

---

## Action Model

The system must always **choose an action type before planning**. Possible actions: research, create_content, automate_browser, operate_integrations, recommend_options, **clarify**. **clarify MUST NEVER EXECUTE.** Browser automation only when user intent implies real-world change.

---

## Execution Ladder

1. Native integration  
2. Direct API  
3. Structured integration  
4. Browser automation  
5. Human assisted  
6. Abort  

Never skip upward unless required. Browser is fallback, not default.

---

## Pause Contract

Pause ONLY for: AUTHENTICATION | CONFIRMATION | UNSOLVABLE_PAGE. One sentence, one primary button, no extra UI.

---

## Proof Contract

A task is completed ONLY if proof exists (IDs, URLs, created records, visible output). No proof → not completed. Completion card always shows: **Done ✔** | What happened | Proof | Next step or "You're all set."

---

## Widget Behavior Rules

Chips → fill input only. Approve → start execution. Continue → resume paused task. Stop → cancel run. No widget may trigger hidden execution. (Exception: the 4 first-run chips run instantly on click per First UX.)

---

## Stream Reliability

Heartbeat every 2s while running. If no events 2s → reconnect. If reconnecting → preserve state. Never blank the panel. User must always see: Working… | Waiting on you… | Recovering…

---

## Trust Language Rule

Replace AI language everywhere. Never use: AI assistant, Ask me anything, Chat, Model. Always use: Run, Handle, Finish, Complete, Outcome, Proof.

---

## Error Contract

Never show stack traces. Always show: What failed | Why | How to fix | One next step.

---

## Launch Criteria

Ready only when: every run shows a visible state; no silent pauses; no empty UI; wrong tasks never execute; all completions have proof; first task succeeds offline; user understands product in &lt;15 seconds. If any fail → fix reliability, do not add features.

---

## What the Agent Must Do

- Audit the codebase against this contract.
- Remove behavior that violates predictability.
- Fix state ambiguity.
- Ensure action selection always precedes planning.
- Ensure proof gate blocks completion.
- Ensure UI always shows progress.
- Ensure clarify never executes.
- Ensure browser only runs when appropriate.
- Do NOT expand scope. Make the system dependable.
