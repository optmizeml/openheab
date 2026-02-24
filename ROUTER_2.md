# Router 2.0 - Multi-Dimensional Intent Routing

## Overview

Router 2.0 upgrades the intent gating layer into a multi-dimensional routing system that classifies user intent across three dimensions:

1. **MODE**: THINK | PREPARE | EXECUTE
2. **DOMAIN**: sales, admin, recruiting, client_acquisition, content, personal, work, school, home, life, business, other
3. **ACTIONABILITY**: pure_content | plan_only | requires_external_action

## Architecture

### Router Output Schema

```typescript
interface RouterOutput {
  mode: IntentMode
  domain: IntentDomain
  actionability: Actionability
  confidence: {
    mode: number
    domain: number
    actionability: number
  }
  reasoning: {
    mode: string
    domain: string
    actionability: string
  }
  requiresClarification: boolean
  clarificationQuestion?: string
  clarificationOptions?: Array<{
    label: string
    value: string
    explanation: string
  }>
  fallbackPlan?: string
}
```

### Classification Rules

**MODE**:
- **THINK**: Content creation, explanation, reasoning, editing, scripts, copy, ideas (NO execution)
- **PREPARE**: Planning, structuring, drafting campaigns, generating assets (NO execution)
- **EXECUTE**: Explicit real-world actions (sending, applying, booking, messaging, browsing) (execution allowed)
- **DEFAULT**: THINK (safe default)

**DOMAIN**:
- **sales**: Sales scripts, pitches, outreach copy
- **admin**: Calendar, scheduling, organization, coordination
- **recruiting**: Job applications, resume, career
- **client_acquisition**: Lead generation, outreach, conversion
- **content**: Social media, blog posts, creative content
- **personal**: Personal tasks, reminders, life admin
- **work**: Work-related tasks, projects, collaboration
- **school**: Homework, assignments, studying
- **home**: Home maintenance, repairs, cleaning
- **life**: Life admin, bills, appointments
- **business**: General business operations
- **other**: Doesn't fit above categories

**ACTIONABILITY**:
- **pure_content**: Pure content generation, no planning needed (e.g., "write a script")
- **plan_only**: Planning/drafting, no execution (e.g., "draft a campaign plan")
- **requires_external_action**: Needs real-world actions (e.g., "send emails", "apply to jobs")

## Examples

### Example 1: Content Request
**Input**: "Write me a sales script"

**Output**:
- MODE: THINK
- DOMAIN: sales
- ACTIONABILITY: pure_content
- Execution: BLOCKED

### Example 2: Planning Request
**Input**: "Draft outreach copy"

**Output**:
- MODE: PREPARE
- DOMAIN: client_acquisition
- ACTIONABILITY: plan_only
- Execution: BLOCKED

### Example 3: Execution Request
**Input**: "Send this script to 100 leads"

**Output**:
- MODE: EXECUTE
- DOMAIN: client_acquisition
- ACTIONABILITY: requires_external_action
- Execution: ALLOWED

## Clarification

When confidence < 0.85 for any dimension:
- `requiresClarification: true`
- `clarificationQuestion`: Max 1-2 questions, minimum needed to proceed safely
- `clarificationOptions`: 2-6 suggested answer buttons (chips) with explanations
- `fallbackPlan`: What to do if user ignores the question

## Storage

Router outputs are stored in `execution_runs.metadata.routerOutput` for audit and analysis.

## Integration

Router is called in `lib/executeos/engine.ts` before planning:

```typescript
routerOutput = await routeIntent(intentText, userId, runId)
```

Router output is passed to planner for domain-aware planning.

---

**Status**: ✅ Implemented
