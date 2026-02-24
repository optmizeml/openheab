# TAPL (Trustworthy Agent Proposal Layer) + Premium UX Polish

## Overview

TAPL adds a proposal stage to ExecutionOS that allows the system to propose execution plans (agent-like) while never overruling protocol gates. The system feels like calm, high-end infrastructure—never using "AI", "agent", "autonomous", or marketing language.

## Key Principles

1. **Advisory Planning Only**: Proposals cannot bypass:
   - Contract gates (assumed/must_rely/irreversible)
   - Guardian gates
   - Scopes
   - Budgets
   - Safe mode
   - Circuit breakers
   - SLO error budget locks
   - Version checks
   - Tab context mismatch rules
   - Max steps = 30

2. **Deterministic**: Same inputs produce same outputs. No browsing, no ML.

3. **Safe Fallback Always Present**: Every proposal set includes at least one safe fallback (non-destructive, max 3 steps).

4. **Calm Language**: No "AI", "agent", "autonomous", "productivity", or marketing terms in UI.

## Implementation

### Core Components

#### 1. Types (`lib/agents/proposal/types.ts`)
- `ProposedPlan`: Plan with plane, steps, confidence, rationale codes, rejection risk codes
- `ProposalContext`: Full context for proposal generation (org, subject, behavior mode, attention level, operational state, scopes, budgets, provider health, etc.)
- `ProposalDecision`: Validation result (accepted/rejected with reason)

#### 2. Proposal Engine (`lib/agents/proposal/proposal-engine.ts`)
Deterministic plan proposal generation:
- Always includes safe fallback
- Prefers plans matching Operator Skill Library skills
- Prefers non-destructive actions
- Avoids manual login risk
- Uses connectors when stable + connected
- Never proposes destructive when degraded/safe mode/budget high/SLO lock

#### 3. Proposal Validator (`lib/agents/proposal/proposal-validator.ts`)
Hard rejection rules checking all protocol gates:
- Contract gates (assumed/must_rely/irreversible)
- Guardian gates (unsafe/halted/degraded)
- Step limit (max 30)
- Scope gates
- Action key permissions
- Safe mode gates
- SLO gates
- Budget gates
- Provider health (circuit breaker)
- Tab context mismatch
- Degraded mode (non-destructive only)

### Integration

#### Sidecar Execute Route (`app/api/sidecar/execute/route.ts`)
TAPL integrated into execution flow:
1. Build `ProposalContext` from existing sources
2. Call `proposePlans(ctx)` if behaviorMode >= assisted
3. Pick best proposal (highest confidence, prefer skills)
4. Validate with `validateProposedPlan`
5. If rejected: use safe fallback or `computeExecutionPlan`, record feed event "Proposed plan rejected — using safe plan."
6. If accepted: route execution with unified ERC idempotency
7. Response includes `plannerMetadata` (never step payloads)

### Premium UX Updates

#### Sidecar Extension Panel (`packages/sidecar-extension/src/panel.js`)
- Shows "Plan selected." when proposal accepted
- Shows "Using safe plan." when proposal rejected
- Reduces visual clutter (no badges explosion, no "mode" talk)

#### Verify Page (`app/verify/event/[executionEventId]/page.tsx`)
- Already adapts to attention level (from Trust Acceleration Loop)
- Copy button now copies `executionos://ref/{executionEventId}` format

### Metrics

Added to `lib/invariants/metrics.ts`:
- `proposal_plans_generated_7d`
- `proposal_accepted_7d`
- `proposal_rejected_7d`
- `safe_fallback_used_7d`

Dynamic metrics for rejection reasons:
- `proposal_rejected_by_reason_{code}_7d`

### Tests

Comprehensive test coverage:
- `tests/agents/proposal-engine.test.ts`: Deterministic outputs, safe fallback always present, no destructive proposals when degraded/safe mode/budget high/SLO lock
- `tests/agents/proposal-validator.test.ts`: Rejects each gate with correct reason code, statements <= 140 chars, no forbidden words

## Success Conditions

1. ✅ User clicks "Run all safe steps" and system selects a plan without calling it AI
2. ✅ If proposal violates gates, it is rejected deterministically and system falls back safely
3. ✅ Feed shows calm rejection message exactly once
4. ✅ No secrets in responses/logs. No PII in proposals
5. ✅ All tests pass and protocol lint STRICT remains green

## Files Created/Modified

### New Files
- `lib/agents/proposal/types.ts`
- `lib/agents/proposal/proposal-engine.ts`
- `lib/agents/proposal/proposal-validator.ts`
- `lib/agents/proposal/index.ts`
- `tests/agents/proposal-engine.test.ts`
- `tests/agents/proposal-validator.test.ts`
- `docs/TAPL_IMPLEMENTATION.md`

### Modified Files
- `app/api/sidecar/execute/route.ts`: Integrated TAPL proposal flow
- `lib/execution/scopes.ts`: Added `getAllowedActionKeys` helper
- `lib/invariants/metrics.ts`: Added proposal metrics
- `lib/skills/picker.ts`: Fixed syntax error
- `packages/sidecar-extension/src/panel.js`: Updated to show proposal status
- `app/verify/event/[executionEventId]/page.tsx`: Updated copy button to use executionos://ref format

## Notes

- Proposal engine is deterministic and testable
- Safe fallback always available even when all other proposals rejected
- All rejection reasons use calm language (<= 140 chars, no forbidden words)
- Idempotency unchanged by proposal acceptance/rejection
- Response never includes step payloads, only counts + plane
