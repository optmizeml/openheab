# Self-Explaining System Layer

ExecutionOS communicates intent and responsibility through behavior. No dashboards, tutorials, or explanations are required for understanding.

Every observable action answers:

1. **What happened**
2. **Why it happened**
3. **What will happen next**
4. **Who is responsible**

## Components

- **Reason translator** (`lib/explanation/reason-translator.ts`): Maps internal decision codes to human statements. Deterministic, no technical or AI terms, ≤140 characters. All feed, execute, and diagnose responses include `reason_code` and `reason_statement`.
- **Outcome predictor** (`lib/explanation/outcome-predictor.ts`): Given OperationalState + decision, returns next expected state description. Deterministic only; no speculation.
- **Responsibility** (`lib/explanation/responsibility.ts`): Returns `user` | `external_system` | `executionos` | `shared_agreement` from decision/reason/state.
- **Unified explanation** (`lib/explanation/types.ts`, `lib/explanation/index.ts`): Standard structure `Explanation { what, why, next, responsibility }`. All execution responses include this.

## Integration

- **Sidecar execute** (`app/api/sidecar/execute/route.ts`): Every response includes `reason_code`, `reason_statement`, and `explanation`.
- **Feed** (`app/api/org/[id]/execution/feed/route.ts`): Each event is enriched with `reason_code` and `reason_statement` from status.
- **Diagnose** (`app/api/org/[id]/execution/diagnose/route.ts`): Returns full `explanation` (with reason_code, reason_statement, what, why, next, responsibility).
- **Verify** (`app/api/verify/event/[executionEventId]/route.ts`): Response body includes `explanation: { what, why, next, responsibility }`.

## Success condition

A new user watches one execution and intuitively understands what the system is doing, why it stopped or continued, what they must do (if anything), and that the system is safe. No documentation needed.
