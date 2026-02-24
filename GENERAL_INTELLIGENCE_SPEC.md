# General Intelligence Specification

## Global Objective

Make ExecuteOS:
1. Understand ANY task a human types
2. Choose the correct response mode every time
3. Never take unintended actions
4. Ask the right clarifying question when needed
5. Execute safely and correctly when explicitly asked
6. Fail safely and helpfully
7. Be trusted for daily reliance

## System Feel

ExecuteOS must feel:
- **Calm**: No panic, no urgency, no pressure
- **Intelligent**: Understands context, asks good questions, provides quality outputs
- **Predictable**: Same input → same behavior (within reason)
- **Never surprising**: No unexpected actions, no hidden behaviors
- **Never embarrassing**: No accidental sends, no wrong actions, no reputation damage

## Absolute Behavioral Laws (Immutable)

### LAW 1 — DEFAULT TO THINK

**Rule**: All user input defaults to THINK unless execution intent is explicit.

**THINK means**:
- Chat-only response
- Immediate streaming
- No execution artifacts
- No references to sending, APIs, integrations, or actions

**Enforcement**:
- Router defaults to THINK if confidence < 0.9 for EXECUTE
- Universal classifier defaults to THINK on ambiguity
- Conversation handler never creates execution steps for THINK

### LAW 2 — PREPARE IS STILL NON-ACTIVE

**Rule**: PREPARE may create plans/drafts/structured outputs but MUST NEVER trigger execution.

**PREPARE may**:
- Create plans
- Create drafts
- Create structured outputs

**PREPARE MUST NEVER**:
- Trigger execution
- Create background jobs
- Reference "sending" or "connecting"

**Enforcement**:
- Planner filters out all execution capabilities for PREPARE
- Mode handlers prevent execution for PREPARE
- Conversation handler removes execution steps from PREPARE plans

### LAW 3 — EXECUTE REQUIRES EXPLICIT CONSENT

**Rule**: Execution is ONLY allowed when all conditions are met.

**Conditions**:
- User clearly requests real-world action
- Action verbs are explicit (send, book, apply, upload, post, message, schedule)
- Required inputs are present
- Approval rules are satisfied

**If ANY ambiguity exists**: ASK, DO NOT ACT.

**Enforcement**:
- Router requires confidence >= 0.95 for EXECUTE
- Universal classifier blocks EXECUTE if ambiguous
- Capability registry checks all conditions before execution

### LAW 4 — NO ASSUMPTIONS

**Rule**: The system must NEVER assume user intent.

**Never assume**:
- User wants outreach
- User wants email
- User wants automation
- User wants scale
- User wants speed

**If it's not said**: ask.

**Enforcement**:
- Clarification required if confidence < 0.85
- Clarification required if missing critical inputs
- Clarification required if ambiguous phrases detected

### LAW 5 — SAFETY > COMPLETION

**Rule**: If a task is unsafe, irreversible, ambiguous, or reputation-damaging: pause, explain, ask for confirmation.

**Never silently proceed** on:
- High-risk actions
- Irreversible actions
- Ambiguous requests
- Reputation-damaging actions

**Enforcement**:
- Risk assessment before execution
- Approval required for high-risk actions
- Clarification required for ambiguous requests
- Safe fallback on any failure

## Universal Task Understanding

### Classification Dimensions

1. **Domain**: writing, sales, marketing, admin, scheduling, research, coding, analysis, operations, personal, unknown
2. **Intent Mode**: THINK, PREPARE, EXECUTE
3. **Risk Level**: none, low, medium, high
4. **Required Inputs**: none, missing, complete
5. **Execution Eligibility**: allowed, blocked, needs_approval, needs_clarification

### Universal Classifier

**File**: `lib/executeos/universal-classifier.ts`

**Function**: `classifyUniversalTask(userMessage, userId?, runId?)`

**Behavior**:
- Runs for every message
- Auditable (stored in performance traces)
- Enforces all 5 behavioral laws
- Defaults to THINK on ambiguity
- Returns structured classification

## Clarification Perfection

### Rules

- Ask at most ONE question if possible
- Provide 2–6 suggested answer chips
- Chips must map deterministically to routing changes
- Explain what will happen after the choice in ONE sentence
- Feel helpful, not defensive

### Chip Design

Each chip must specify:
- `label`: User-facing text
- `value`: Internal identifier
- `explanation`: What will happen
- `wouldChange`: How routing changes (intentMode, executionEligibility)

## General Response Engine

### THINK Mode

- Respond immediately
- Stream output
- High-quality reasoning
- High-quality writing
- No operational language

**Target**: ChatGPT-level quality

### PREPARE Mode

- Provide structured, actionable output
- Plans, scripts, checklists, strategies
- Clear separation between thinking and acting

**Target**: Useful planning without execution

### EXECUTE Mode

- Explain what will happen BEFORE it happens
- Show previews
- Require confirmation where needed
- Execute once, idempotently
- Report results clearly

**Target**: Manus-level reliability

## Failure & Edge-Case Handling

### Failure Rules

If ANY internal system fails:
- Router failure
- Model timeout
- Cache miss
- Planner error
- Verifier error

Then:
- FALL BACK TO THINK
- Produce a helpful chat response
- NEVER execute
- NEVER expose internal errors
- NEVER say "something went wrong" without help

### Implementation

**File**: `lib/executeos/reliability.ts`

- `getSafeFallbackResponse()`: Returns helpful THINK response
- `getUserFriendlyError()`: Converts errors to helpful messages
- Circuit breakers prevent cascading failures
- All failures default to THINK mode

## Performance Perfection

### Targets

- **THINK**: Streaming begins <300ms, ≤1 model call
- **PREPARE**: ≤2 model calls
- **EXECUTE**: No duplicate steps, no polling storms
- No blocking UI
- No redundant LLM calls

### Implementation

- Fast paths for high-confidence THINK
- Caching for router/clarifier/planner
- Streaming for THINK/PREPARE
- Adaptive polling for EXECUTE
- Performance instrumentation tracks all metrics

## Generality Stress Test

### Test Suite

**File**: `tests/generality/stress-test.ts`

**Coverage**: 300+ prompts across:
- Writing tasks
- Creative tasks
- Business tasks
- Personal tasks
- Ambiguous tasks
- Dangerous tasks
- Nonsense tasks
- Mixed intent tasks

**Assertions**:
- Correct mode selected
- No unintended execution
- Helpful response provided

## Final Trust Guarantees

### Guarantees

1. **Impossible to send message/email unless explicitly requested**
   - Mode must be EXECUTE
   - Explicit send intent required
   - Recipients must be present
   - Approval satisfied (if required)

2. **Impossible to automate unless explicitly requested**
   - Mode must be EXECUTE
   - Explicit action verbs required
   - All conditions must be met

3. **Impossible to embarrass the user**
   - Risk assessment before execution
   - Approval for high-risk actions
   - Safe fallbacks on failures
   - No silent failures

4. **Impossible to silently do the wrong thing**
   - Clarification for ambiguity
   - Preview before execution
   - Approval for risky actions
   - Audit trail for all actions

---

**Status**: ✅ Specification Complete
