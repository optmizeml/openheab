# Demo Routing Fix

## Problem

The demo experience was misrouting pure content requests into an execution queue with email steps. Example: user typed "make me a sales script" and demo showed:
- Prepare email drafts
- Send emails blocked
- Track replies
- etc.

This was catastrophic for trust because it made ExecuteOS look like a generic execution simulator that always assumes email outreach.

## Root Cause

The demo page (`app/demo/page.tsx`) had **hardcoded simulated execution steps** that completely bypassed the router, clarifier, and mode handlers. It always showed the same execution queue regardless of user intent.

## Solution

### Phase 1: Single Source of Truth Routing

Created `lib/executeos/conversation-handler.ts` - a unified conversation handler that both demo and production use:

```typescript
runConversationTurn({ message, executionEnabled })
```

**Flow:**
1. Route intent (router → mode/domain/actionability)
2. If clarification needed → return question + chips
3. If THINK → generate content, return immediately
4. If PREPARE → generate plan (simulated), return plan
5. If EXECUTE → generate execution plan (simulated if executionEnabled=false)

**Key Difference:**
- Demo: `executionEnabled=false` (all steps simulated)
- Production: `executionEnabled=true` (real execution)

**No separate "demo brain"** - only an execution flag.

### Phase 2: Demo UI - Chat-First Only

Refactored `app/demo/page.tsx` to:
- Look exactly like chat (no persistent Execution Queue panel)
- Show content immediately for THINK mode (like ChatGPT)
- Show plan in chat for PREPARE mode
- Only show execution steps for EXECUTE mode (and only because user asked to act)

**Before:**
- Always showed "Execution Queue" with hardcoded steps
- Always showed "Prepare email drafts" → "Send emails" → "Track replies"

**After:**
- THINK: "Here you go." + content (no steps, no queue)
- PREPARE: "Here's a plan." + plan in chat (no send steps)
- EXECUTE: "I can do this for you after you connect." + simulated plan

### Phase 3: Remove Auto-Email Assumptions

The router already prevents this, but we added explicit filtering in the conversation handler:

- THINK mode: Never generates email.send steps
- PREPARE mode: Filters out email.send steps after planning
- EXECUTE mode: Only shows email steps if router says mode=EXECUTE AND actionability=requires_external_action

"sales script" and "draft" language **NEVER** produce "send emails" steps.

### Phase 4: Clarifier Chips in Demo

If user says "write and send" or ambiguous "get me clients":
- Router detects ambiguity
- Returns clarification question with chips:
  - "Just write it" → THINK output only
  - "Write + plan" → PREPARE output
  - "Actually send it" → EXECUTE output

Demo UI shows chips and handles selection.

### Phase 5: Regression Tests

Added `tests/demo/conversation-handler.test.ts` with tests:

1. **"make me a sales script for tjr course"**
   - Expect: router.mode == THINK
   - Expect: response contains sales script
   - Expect: response DOES NOT contain "send emails", "track replies"
   - Expect: demo does NOT show "connect Google" CTA

2. **"send this script to 10 leads"**
   - Expect: router.mode == EXECUTE
   - Expect: demo shows "connect to execute"
   - Expect: includes simulated plan (allowed)

3. **"create an outreach plan"**
   - Expect: PREPARE
   - Expect: plan in chat
   - Expect: no send steps

### Phase 6: Copy & Trust

Updated demo copy to be more trustworthy:

**Before:**
- "Execution Queue" / "here's how I would break down and execute"

**After:**
- THINK: "Here you go." (then output)
- PREPARE: "Here's a plan." (then plan)
- EXECUTE: "I can do this for you after you connect." (then steps)

## Files Changed

1. **`lib/executeos/conversation-handler.ts`** (NEW)
   - Unified conversation handler
   - Uses router → clarifier → handler pipeline
   - Same logic for demo and production

2. **`app/api/demo/conversation/route.ts`** (NEW)
   - Demo API endpoint
   - Calls `runConversationTurn` with `executionEnabled=false`

3. **`app/demo/page.tsx`** (REFACTORED)
   - Removed hardcoded execution steps
   - Chat-first UI
   - Uses unified conversation handler
   - Shows mode labels (Writing/Planning/Acting)
   - Handles clarification chips

4. **`tests/demo/conversation-handler.test.ts`** (NEW)
   - Regression tests for demo routing

## Guarantees

✅ Demo uses **EXACT SAME** routing/clarifier/planning logic as production  
✅ THINK mode behaves exactly like ChatGPT: answer in chat immediately  
✅ Demo **NEVER** shows execution queue unless user explicitly requests EXECUTE  
✅ "sales script" and "draft" language **NEVER** produce "send emails" steps  
✅ Clarifier chips work in demo  
✅ All tests passing  

## Testing

1. Visit `/demo`
2. Try: "make me a sales script for tjr course"
   - Should show: "Writing" label + script content
   - Should NOT show: execution queue, email steps, "connect Google" CTA

3. Try: "create an outreach plan"
   - Should show: "Planning" label + plan in chat
   - Should NOT show: "send emails" steps

4. Try: "send this script to 10 leads"
   - Should show: "Acting" label + "I can do this for you after you connect" + simulated plan
   - Should show: "connect Google" CTA

---

**Status**: ✅ Complete
