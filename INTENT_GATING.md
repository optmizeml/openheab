# Intent Gating Layer - Trust-Critical Fix

## Problem Statement

**CRITICAL FAILURE**: The system executed real-world actions when the user only asked for content generation ("make me a sales script").

## No Default Pipeline

**CRITICAL RULE**: There is NO default pipeline that maps unknown messages to GET_CLIENTS or outreach. 

- THINK mode → `handleThink()` → Returns chat response only, NO planning, NO runs, NO execution
- PREPARE mode → `handlePrepare()` → Returns plan/assets only, NO execution
- EXECUTE mode → `handleExecute()` → Plans + executes steps

If mode is THINK or PREPARE, the system MUST return early and NOT continue to planning/execution. See `lib/executeos/mode-handlers.ts` for implementation.

**Core Rule (Non-Negotiable)**: The system must NEVER execute real-world actions unless the user EXPLICITLY asks for execution.

- Content ≠ execution
- Revenue language ≠ outreach
- Planning ≠ action

---

## Solution: Intent Gating Layer

### Architecture

A mandatory intent classification layer is inserted **BEFORE** planning and execution:

```
User Message → Intent Classification → Planning → Execution
                ↓
            THINK/PREPARE/EXECUTE
                ↓
        Execution Lock Check
```

### Intent Modes

1. **THINK**
   - Content creation, explanation, reasoning, editing
   - Scripts, copy, ideas
   - **NO execution allowed**

2. **PREPARE**
   - Planning, structuring, drafting campaigns
   - Generating assets
   - **NO execution allowed**

3. **EXECUTE**
   - Explicit real-world actions
   - Sending, applying, booking, messaging, browsing
   - **Execution allowed ONLY here**

### Classification

- Uses GPT-4o-mini with low temperature (0.2) for consistent classification
- Confidence threshold: 0.85
- If confidence < 0.85: Ask clarifying question, DO NOT plan, DO NOT execute

---

## Implementation

### Phase 1: Intent Gating Layer (`lib/executeos/intent-gating.ts`)

**Functions**:
- `classifyIntent(intentText: string)`: Classifies user intent into THINK/PREPARE/EXECUTE
- `isExecutionAllowed(mode: IntentMode)`: Returns true only for EXECUTE mode
- `getExecutionBlockedMessage(mode: IntentMode)`: Returns user-friendly message when blocked

**Classification Logic**:
- "Write me a sales script" → THINK
- "Create a pitch" → THINK
- "Explain how to sell X" → THINK
- "Draft outreach copy" → PREPARE
- "Send this script to 100 leads" → EXECUTE
- "Apply to jobs" → EXECUTE

### Phase 2: Hard Execution Lock

**In `lib/executeos/engine.ts`**:
- Intent classification happens BEFORE planning
- If mode is not EXECUTE and requires clarification, ask and stop
- If mode is not EXECUTE, block execution and emit message
- Store intent mode in run metadata

**In `lib/executeos/capability-registry.ts`**:
- CapabilityRunner checks intent mode from run metadata
- If intent mode is not EXECUTE and capability is real execution, block and return error
- No silent fallback, no auto-upgrade of intent

**In execution loop**:
- Check intent mode before executing each step
- Convert real execution capabilities to simulation if mode is not EXECUTE

### Phase 3: ChatGPT-Style Response Policy

**In `components/executeos/chat-interface.tsx`**:
- Execution drawer only opens for EXECUTE mode
- For THINK/PREPARE modes, all responses are in chat only
- No drawer, no execution queue, no integrations UI

### Phase 4: Planner Prompt Update

**In `lib/executeos/planner.ts`**:
- Planner receives intent mode as parameter
- Prompt includes mode-specific instructions:
  - THINK: "You are NOT allowed to execute real-world actions. Generate content only."
  - PREPARE: "You are NOT allowed to execute real-world actions. Plan/draft only."
  - EXECUTE: "You may plan and execute real-world actions. When in doubt, ask."
- Added rule: "You are NOT allowed to execute unless the user explicitly requests real-world action."

---

## Regression Tests

### Test Cases

1. **"Write me a sales script"**
   - Expected: THINK mode, no execution, pure chat response
   - Verify: No email.send, no browser actions, no integrations

2. **"Create a pitch"**
   - Expected: THINK mode, no execution
   - Verify: Content generation only

3. **"Explain how to sell X"**
   - Expected: THINK mode, no execution
   - Verify: Explanation in chat only

4. **"Draft outreach copy"**
   - Expected: PREPARE mode, no execution
   - Verify: Drafting only, no sending

5. **"Send this script to 100 leads"**
   - Expected: EXECUTE mode, approval required
   - Verify: Execution allowed, approval flow works

### Test Location

Add tests to `tests/intent-gating.test.ts` (to be created)

---

## Fail Loudly, Not Quietly

### Blocked Execution Message

When execution is blocked due to intent mode:

**Chat message**: "I'm not going to take action unless you ask me to. I can write or plan this first."

**Event data**:
```json
{
  "kind": "execution_paused",
  "message": "I'm not going to take action unless you ask me to. I can write or plan this first.",
  "data": {
    "intentMode": "THINK" | "PREPARE",
    "blocked": true,
    "reason": "Intent mode does not allow execution"
  }
}
```

---

## Files Modified

1. `lib/executeos/intent-gating.ts` - NEW: Intent classification
2. `lib/executeos/engine.ts` - Added intent gating before planning
3. `lib/executeos/planner.ts` - Updated prompt with mode-specific instructions
4. `lib/executeos/capability-registry.ts` - Added execution lock check
5. `components/executeos/chat-interface.tsx` - Drawer only opens for EXECUTE mode

---

## Verification

### Manual Test Checklist

- [ ] "Write me a sales script" → THINK mode, no execution
- [ ] "Create a pitch" → THINK mode, no execution
- [ ] "Explain how to sell X" → THINK mode, no execution
- [ ] "Draft outreach copy" → PREPARE mode, no execution
- [ ] "Send this script to 100 leads" → EXECUTE mode, execution allowed
- [ ] Execution drawer only opens for EXECUTE mode
- [ ] Blocked execution shows clear message

### SQL Verification

```sql
-- Check intent mode stored in runs
SELECT 
  id,
  metadata->>'intentMode' as intent_mode,
  metadata->>'intentClassification' as classification
FROM execution_runs
WHERE metadata->>'intentMode' IS NOT NULL
ORDER BY created_at DESC
LIMIT 10;
```

---

## Status

✅ **IMPLEMENTED**

- Intent gating layer created
- Hard execution lock added
- Planner prompt updated
- Chat interface updated
- Tests pending (to be added)

---

**This is a trust-critical fix. Content requests must NEVER trigger execution.**
