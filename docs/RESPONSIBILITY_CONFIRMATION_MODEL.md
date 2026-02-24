# Responsibility Confirmation Model

**Purpose:** Convert execution into trust. After every completed run, the system produces a **structured human confirmation** of responsibility taken and finished—not a receipt or a log.

Aligned with `docs/SYSTEM_CONSTITUTION.md`: no fake completion; proof required; one sentence, one next step.

---

## Replace completion behavior

Every **successful** run ends with:

1. **Handled ✔**
2. A natural-language confirmation: *"I've taken care of this."*
3. Specifics:
   - What I did  
   - What result exists now  
   - What you don't need to worry about anymore  
4. **Next step** or reassurance  

Examples:

- *"I've sent the email and it's delivered. You don't need to follow up unless they reply."*
- *"I booked the appointment. You're confirmed for Tuesday at 3pm."*
- *"I created the document and saved it. You can access it anytime from the link."*

---

## Rules

The confirmation must:

1. Remove uncertainty  
2. State final world state  
3. Tell the user what mental load is gone  
4. Never sound technical  
5. Never sound like a report  
6. Never say "completed"  
7. Never say "task finished"  
8. Never repeat raw proof data  

Proof remains **visible but separate** (its own section below the confirmation).

---

## Ownership guarantee

If the system **cannot verify** final world state, it must **not** show "Handled ✔".

Instead:

- **Headline:** *"I wasn't able to fully finish this yet."*  
- **Body:** The recovery step (what to do next).  

Never fake closure. Failed or needs-you runs use this path.

---

## Persistence (lightweight)

A short summary of each **handled** responsibility is stored, e.g.:

- "Sent email to X"  
- "Booked appointment"  
- "Created document"  

Used **only** to improve future confirmations (e.g. *"You asked me to follow up — I've sent another message."*).  
This is **not** a memory or suggestions feature—only continuity phrasing.

---

## UI placement

The confirmation **replaces** the previous completion summary message. Structure:

1. **Handled ✔** (or recovery headline)  
2. Human confirmation paragraph  
3. **Proof** section (separate)  
4. Optional **Next step**  

The existing proof block (anchors, receipt) remains below.

---

## Implementation

- **Generator:** `lib/executeos/responsibility-confirmation.ts`  
  - `getResponsibilityConfirmation(event)` → `{ handled, headline, confirmation, proofSection, nextStep, summaryShort }`  
  - Ownership gate: `handled` only when terminal is `COMPLETE_WITH_PROOF` or verified `NEEDS_VERIFICATION`.  
  - Forbidden phrases stripped from text.  
- **Persistence:** `lib/executeos/handled-summaries.ts` + `POST /api/responsibility/summary`  
  - Table: `handled_responsibility_summaries` (user_id, goal_id, run_id, summary_short, created_at).  
- **UI:**  
  - Chat: `execution_completed` messages use the confirmation (headline + confirmation + next step); proof in `data.proofSection`.  
  - `RunReceipt` accepts optional `responsibilityConfirmation` and renders the block when present.

---

## Verification (tests)

1. Every `execution_completed` produces confirmation text.  
2. Confirmation contains a final-world-state phrase (e.g. "taken care of", "delivered", "saved").  
3. Failed runs never produce "Handled ✔".  
4. Proof is still displayed separately.  
5. Confirmation never contains forbidden words ("completed", "task finished").
