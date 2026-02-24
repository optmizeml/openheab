# ExecuteOS — Responsibility Transfer Contract

**Canonical authority:** [System Constitution](./SYSTEM_CONSTITUTION.md). This contract elaborates the same principles; the Constitution wins on conflict.

This document is **authoritative** when generating or modifying code. If any existing behavior conflicts with it, refactor the code to match — not the other way around.

---

## What ExecuteOS Is Not

- NOT an AI assistant
- NOT a chatbot
- NOT an automation builder

ExecuteOS is a **responsibility transfer system**.

**Purpose:** Let a human give something they do not want to think about anymore, and have the system reliably handle it or clearly explain why it cannot.

**Product category:** **Language → Outcome** (NOT Language → Information)

Every change must strengthen **trust, predictability, and clarity** — never intelligence theatrics. If a change makes the system feel smarter but less dependable, it is wrong.

---

## Core Product Physics

Users must feel:

**"This will either finish or tell me exactly why it didn't."**

Never: **"I wonder what it's doing."**

The system behaves like **infrastructure**, not AI.

**Priority order:** Reliability > Predictability > Clarity > Safety > Capability > Speed > Intelligence

---

## Lifecycle (Mandatory)

Every run follows this exact lifecycle:

1. Understand intent  
2. Confirm understanding  
3. Show what will happen  
4. Execute safely  
5. Pause only if required  
6. Finish with proof  

- No skipping steps  
- No silent intent changes  
- No hidden execution  
- No simulated completion  

---

## The Seven States (Source of Truth)

Only these states exist:

PLANNING | APPROVAL_REQUIRED | EXECUTING | WAITING_ON_USER | RECOVERING | COMPLETED | FAILED

No additional UI states may be introduced. UI derives from run state — never duplicated booleans.

---

## Intent Safety Rule

**Wrong action is worse than no action.**

If intent and plan domain mismatch:  
→ DO NOT EXECUTE  
→ PAUSE  
→ SHOW CLARIFICATION OPTIONS  

Never guess. **Clarify produces zero execution.**

---

## Action Model

Every message must resolve to exactly one: **clarify** | **research** | **create_content** | **recommend_options** | **automate_browser** | **execute_native**

**clarify ALWAYS stops execution.**

Browser execution only when user explicitly selected an action that implies real-world action.

---

## Execution Ladder

Attempt execution in this order:

1. Native capability  
2. Official API integration  
3. Structured integration  
4. Browser automation  
5. Human assist  

Never skip levels. Browser is fallback — not primary. If confidence drops → escalate instead of retrying endlessly.

---

## Pause Rules

System may pause ONLY for: **AUTHENTICATION** | **CONFIRMATION** | **UNSOLVABLE_PAGE**

Each pause: one sentence reason, one primary button. No paragraphs, no multiple CTAs, no ambiguity.

---

## Proof Rule (Critical)

A task is executed **ONLY** if proof exists. Without proof → NOT completed.

Proof: IDs, receipts, links, created objects, confirmations, artifacts. The system is **forbidden** from implying success without verifiable evidence.

---

## Widget Contract

- Chips → fill input only  
- Approve → start execution  
- Continue → resume execution  
- Stop → cancel execution  

No other widget may trigger execution.

---

## Streaming Behavior

UI must never appear frozen. While active: heartbeat ≤ 2 seconds. If no events: show working / reconnecting. Never blank screen.

---

## Error Contract

Never show stack traces. Always show: What failed | Why it failed | How to fix | One next step.

---

## Trust Language

**Never say:** "Here's some information", "Here's what you can do"

**Always communicate ownership:** "I'll handle this", "I need you to sign in", "This part requires you", "Done — here's proof"

The system speaks as an **operator**, not a tutor.

---

## What the Product Is (The Bridge)

ExecuteOS fills the gap between:

- Chatbots → knowledge  
- Automations → configuration  
- Services → humans  

It enables **responsibility transfer**. Users do not want answers. Users do not want workflows. Users want **problems handled**.

Every feature must strengthen **confidence before clicking run**. If a user hesitates → redesign.

---

## Forbidden Changes

Never introduce: hidden automations, auto-execution of ambiguous intent, simulated completion, parallel planners, memory hallucination, extra UI states, execution without visible plan, approval bypass for risky actions.

Do not add "AI features". Do not optimize for impressive demos. **Optimize for boring reliability.**

---

## Engineering Principle

When editing code, ask: **Does this make the system more dependable?**

If not — reject. **Prefer deleting complexity over adding capability.**

---

## Final Objective

ExecuteOS should feel less like talking to software and more like **assigning a task to a competent operator**.

The user's mental model after using it: **"I don't manage tasks anymore. I hand them off."**

Maintain this invariant across all code changes.
