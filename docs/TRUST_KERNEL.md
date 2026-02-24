# Trust Kernel

## Overview

The Trust Kernel is the **single enforcement choke point** for all execution in ExecutionOS. Every execution entrypoint must call `evaluateExecutionContract` BEFORE planning, enqueueing, or executing any action.

## Purpose

The Trust Kernel unifies all execution gate checks into a single, auditable location. This ensures:
- **No bypass is possible**: All execution paths go through the kernel
- **Consistent enforcement**: Same rules applied everywhere
- **Clear decision codes**: Structured reason codes for debugging and user messaging
- **Audit trail**: All gate decisions are traceable

## Interface

### Input

```typescript
interface TrustKernelInput {
  organizationId: string
  operationalState: OperationalState | null
  guardianMode?: 'normal' | 'degraded' | 'unsafe' | 'halted'
  budgetMetric?: 'actions_per_hour' | 'sidecar_runs_per_hour' | 'runtime_runs_per_hour'
  provider?: string // For circuit breaker check (connectors only)
  plane?: 'connectors' | 'sidecar' | 'runtime_node'
}
```

### Output

```typescript
interface TrustKernelOutput {
  allowed: boolean
  decisionCode: TrustKernelDecisionCode
  reason: string
  nonDestructiveOnly: boolean
  guardianMode: 'normal' | 'degraded' | 'unsafe' | 'halted'
  reasonCode?: string // For kill switch reason codes
}
```

### Decision Codes

- `allowed`: Execution is permitted
- `skipped_by_contract`: Blocked by contract gates (assumed/must_rely/irreversible)
- `blocked_guardian`: Blocked by guardian mode (unsafe/halted) or kill switch
- `blocked_budget`: Blocked by budget limits
- `blocked_circuit_open`: Blocked by circuit breaker (connectors only)
- `blocked_slo_exceeded`: Blocked by SLO error budget

## Gate Priority Order

The kernel evaluates gates in this order (highest priority first):

1. **Contract Gates**: `assumed=true`, `reliance=must_rely`, or `finality=irreversible` → `skipped_by_contract`
2. **Guardian Gates**: `unsafe` or `halted` → `blocked_guardian`; `degraded` → `nonDestructiveOnly=true`
3. **Kill Switch Gates**: Global or org-level kill switch → `blocked_guardian`
4. **Budget Gates**: Budget exceeded → `blocked_budget`
5. **Circuit Breaker Gates**: Provider circuit open (connectors only) → `blocked_circuit_open`
6. **SLO Gates**: Error budget exhausted → `blocked_slo_exceeded`

## Integration Points

The Trust Kernel must be called in these execution entrypoints:

1. **`app/api/sidecar/execute/route.ts`**: Before `computeExecutionPlan` or `pickSkill`
2. **`lib/reality/repair-orchestrator.ts`**: Before `computeExecutionPlan` or `pickSkill`
3. **`app/api/cron/autopilot/route.ts`**: Before planning for each intent
4. **`app/api/cron/connector-execution/route.ts`**: Before executing each queued action

### Example Integration

```typescript
import { evaluateExecutionContract } from '@/lib/kernel/trust-kernel'
import { buildOperationalState } from '@/lib/standard/state-primitive'

// Get operational state
const operational = await buildOperationalState({
  organizationId: orgId,
  subjectType,
  subjectFingerprint,
})

// Evaluate Trust Kernel
const kernelResult = await evaluateExecutionContract(supabase, {
  organizationId: orgId,
  operationalState: operational,
  budgetMetric: 'actions_per_hour',
  plane: 'connectors',
  provider: 'jira',
})

if (!kernelResult.allowed) {
  // Return early with kernel decision
  return {
    decision: kernelResult.decisionCode,
    reasonCode: kernelResult.reasonCode || kernelResult.decisionCode,
  }
}

// Kernel passed - proceed with planning/execution
// Use kernelResult.guardianMode and kernelResult.nonDestructiveOnly
```

## Reason Codes

The kernel returns `reasonCode` for specific blocking reasons:

- Contract gates: `assumed`, `must_rely`, `irreversible`
- Guardian gates: `guardian_halted`, `guardian_unsafe`
- Kill switches: `GLOBAL_DISABLED`, `INCIDENT`, `ORG_DISABLED`, etc.

These reason codes are compatible with `why-blocked.ts` and feed messaging.

## Non-Destructive Only Mode

When `nonDestructiveOnly=true` (guardian mode is `degraded`), the kernel allows execution but downstream code must filter out destructive actions. The plan engine and execution routers handle this filtering automatically.

## Testing

See `tests/kernel/trust-kernel.test.ts` for comprehensive test coverage of all gate conditions and priority ordering.

## Non-Negotiables

- **No bypass**: All execution MUST go through the kernel
- **No duplicate checks**: Gate logic exists ONLY in the kernel
- **Consistent decisions**: Same inputs always produce same outputs
- **Audit trail**: All decisions are traceable via decision codes
