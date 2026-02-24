# Agent Planners

## Overview

Agent planners can **propose plans**, but **never execute directly**. All execution remains kernel-governed through the Trust Kernel.

## Architecture

### Planner Interface

```typescript
interface Planner {
  name: string
  version: string
  plan(input: PlannerInput): Promise<PlannerOutput>
}
```

### Planner Input

- `orgId`: Organization ID
- `subject`: Subject type and fingerprint
- `operationalState`: Current operational state
- `observedState`: Optional observed state (for drift detection)
- `desiredEffect`: Optional desired action/effect
- `behaviorMode`: Current behavior mode
- `availablePlanes`: Available execution planes
- `scopeAllowedPlanes`: Planes allowed by scopes
- `nonDestructiveOnly`: Whether only non-destructive actions are allowed

### Planner Output

- `proposedSteps`: Array of proposed execution steps
- `confidence`: Confidence level (0-1)
- `explanation`: Human-readable explanation (no PII)
- `plannerName`: Name of planner used
- `plannerVersion`: Version of planner

## Available Planners

### Deterministic Planner (Default)

**Location**: `lib/agents/planners/deterministic.ts`

- Uses rules/heuristics (NOT LLM calls)
- Works even if AI bubble pops
- Always available and enabled

**Rules**:
1. If drift detected → propose repair steps
2. If intent exists → propose completion steps
3. If no specific intent → propose safe observation steps

### LLM Planner (Optional, OFF by default)

**Location**: `lib/agents/planners/llm.ts`

- Disabled unless `LLM_PLANNER_ENABLED=1`
- Must NOT send PII (emails, long numbers, currency, invoice IDs, user text)
- Only sends: subject type, sanitized state labels, allowed action keys, reference IDs

## Plan Validation

**Location**: `lib/agents/validate-proposed-plan.ts`

All agent-proposed plans are validated before use:

1. **Max Steps**: Plan must not exceed 30 steps
2. **Action Keys**: Every action_key must be allowed by scopes
3. **Non-Destructive Filter**: If `nonDestructiveOnly=true`, filter out destructive actions
4. **Forbidden Actions**: Never allow forbidden actions (delete_all, wipe, format)

If validation fails, the system falls back to existing `computeExecutionPlan` logic.

## Integration

### Plan Engine Integration

The planner is called in `computeExecutionPlan` when:
- `behaviorMode >= assisted` AND
- (`intentExistsForSubject` OR `repair_drift` present)

**Flow**:
1. Trust Kernel runs FIRST (before planner)
2. If kernel allows, try agent planner
3. Validate proposal
4. If valid, use agent plan; otherwise fall back to existing logic

### Observability

Planner metadata is recorded in execution runs:
- `planner_name`
- `planner_version`
- `planner_confidence`
- `plan_source`: `'agent_planner'` | `'skill'` | `'plan_engine'`
- `rejection_reason`: If plan was rejected

## Non-Negotiables

- **No direct execution**: Planners only propose plans
- **Kernel enforced**: All plans must pass Trust Kernel checks
- **No PII**: LLM planner must never send PII
- **Deterministic fallback**: System works even if AI fails
- **Validation required**: All proposals must be validated

## Testing

- `tests/agents/planner-deterministic.test.ts`: Tests deterministic planner
- `tests/agents/plan-validation.test.ts`: Tests plan validation
