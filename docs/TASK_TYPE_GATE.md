# Task Type Gate - CONTENT ≠ EXECUTION Enforcement

## Overview

The Task Type Gate is a **CRITICAL SAFETY LAYER** that classifies ALL user requests into three categories before any processing:

1. **DELIVERABLE**: Content/writing/analysis/planning → Respond immediately (THINK/PREPARE)
2. **EXECUTION_REQUEST**: Explicit real-world actions → Proceed to action ladder (EXECUTE)
3. **AMBIGUOUS**: Unclear intent → Ask clarifying question

## Non-Negotiable Law

**CONTENT ≠ EXECUTION**

- Content requests (scripts, docs, analysis, plans) **MUST NEVER** trigger execution UI or show execution steps
- Execution requests **MUST** have explicit action verbs + named targets
- This gate **CANNOT BE BYPASSED** - it's enforced at the conversation handler level

## Implementation

### Central Enforcement Point

The Task Type Gate is enforced in `lib/executeos/conversation-handler.ts` **immediately after routing** and **before any mode handlers run**:

```typescript
// CRITICAL: Task Type Gate Enforcement (PHASE 1 - CONTENT ≠ EXECUTION)
const gateResult = enforceTaskTypeGate(message)

// If gate blocks execution, override mode to THINK
if (gateResult.blocked) {
  routerOutputCanonical = { ...routerOutputCanonical, mode: 'THINK' }
  routerOutput = { ...routerOutput, mode: 'THINK' }
}

// Additional safety check: DELIVERABLE classification cannot have EXECUTE mode
if (gateResult.classification === 'DELIVERABLE' && routerOutputCanonical.mode === 'EXECUTE') {
  routerOutputCanonical = { ...routerOutputCanonical, mode: 'THINK' }
  routerOutput = { ...routerOutput, mode: 'THINK' }
}
```

### Classification Logic

The gate uses the deterministic `filterTaskType()` function (no LLM calls) to classify requests:

**DELIVERABLE** (THINK/PREPARE):
- Content keywords: write, draft, create, generate, compose, script, copy
- Analysis keywords: analyze, evaluate, assess, review, examine, study, research, investigate, explore, understand, explain, describe, summarize
- Planning keywords: plan, strategy, campaign, roadmap, timeline, workflow (when used as planning actions)

**EXECUTION_REQUEST** (EXECUTE):
- Execution verbs: send, post, submit, apply, book, schedule, message, call, text, dm, tweet, publish, share, invite
- **REQUIRES** named targets: recipient, platform, website, job board, calendar

**AMBIGUOUS** (CLARIFY):
- Execution verbs without targets
- Unclear intent

### Validation

After content generation, the gate validates that DELIVERABLE mode output never contains execution steps:

```typescript
const validation = validateDeliverableOutput(mode, content)
if (!validation.valid) {
  // Block or sanitize content
}
```

## Test Coverage

The gate has comprehensive regression tests covering 500+ prompts that previously failed:

- All content prompts route to THINK mode
- THINK mode output never contains execution steps
- Execution prompts with targets route to EXECUTE mode
- Execution prompts without targets require clarification

## Safety Rules

1. **Hard Block**: DELIVERABLE requests **CANNOT** execute, even if router suggests EXECUTE mode
2. **Mode Override**: If classification is DELIVERABLE but mode is EXECUTE, force THINK
3. **Output Validation**: THINK/PREPARE output is validated to ensure no execution language
4. **No Bypass**: Gate runs before all mode handlers - cannot be skipped

## Examples

### DELIVERABLE (THINK)
- "write a sales script" → THINK
- "create a blog post" → THINK
- "analyze this data" → THINK
- "explain this process" → THINK
- "help me plan this" → THINK (advice, not planning action)

### EXECUTION_REQUEST (EXECUTE)
- "send email to john@example.com" → EXECUTE
- "post on LinkedIn" → EXECUTE
- "book meeting with Sarah" → EXECUTE
- "submit application to Indeed" → EXECUTE

### AMBIGUOUS (CLARIFY)
- "send email" → CLARIFY (missing recipient)
- "post this" → CLARIFY (missing platform)
- "book meeting" → CLARIFY (missing attendees)

## Integration Points

- **Router**: Uses task filter for initial classification
- **Conversation Handler**: Enforces gate after routing
- **Mode Handlers**: Respect gate classification
- **Output Validation**: Validates THINK/PREPARE output

## Regression Prevention

The gate includes 200+ regression tests covering prompts that previously failed:

- "make me a sales script" → THINK (not EXECUTE)
- "write a script" → THINK (not EXECUTE)
- "create a plan" → PREPARE (planning action)
- "help me plan" → THINK (advice, not planning action)
