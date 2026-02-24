# POLICY BRAIN (DECISION AUTHORITY LAYER)

## Overview

The Policy Brain allows users to define preferences once, and ExecutionOS makes consistent decisions forever. It removes micro-decisions by learning from user behavior and applying policies automatically.

## Core Principles

1. **Set Once, Apply Forever**: Users define preferences, system remembers
2. **Learning from Behavior**: System learns from repeated approvals/denials
3. **Exception Memory**: Remembers user corrections to prevent repeating mistakes
4. **Simulation Preview**: Shows how policy would have handled past cases
5. **Safety Guardrails**: Never auto-executes unsafe actions

## Components

### PHASE 1: User Policy Model

**UserPolicy** defines decision rules per category:
- `actionRule`: `auto` | `ask` | `never`
- `maxAmount`: Maximum amount for auto-execution
- `confidenceThreshold`: Minimum confidence required
- `timeBufferDays`: Days to wait before auto-executing
- `escalationPreference`: What to do on failure

**Categories**: subscriptions, refunds, invoices, payments, accounts, communication

**Defaults**: Low risk → auto, medium/high → ask

### PHASE 2: Action Decision Engine

**DecisionEngine** evaluates before any action:
- Risk level
- Confidence
- User policy
- Reversibility
- Domain exceptions

**Output**: `auto_execute` | `ask_user` | `do_not_execute`

**Integration**: Called before browser actions and in execution policy checks.

### PHASE 3: Learning Adjustments

**Learning System** tracks approvals:
- Records each approval/denial
- After 3 approvals with >80% rate → suggests `auto`
- After 5 denials with <20% rate → suggests `never`
- User can accept/dismiss suggestions

**UI**: `<LearningSuggestion>` component shows suggestions.

### PHASE 4: Exceptions Memory

**DecisionException** remembers user corrections:
- Domain-specific overrides
- Prevents repeating mistakes
- Takes precedence over general policy

**Example**: User corrects "never cancel Netflix" → exception created for netflix.com/subscriptions.

### PHASE 5: Simulation Preview

**Simulation Engine** shows retrospective decisions:
- Simulates how current policy would handle last 5 cases
- Builds trust through transparency
- Shows actual vs. simulated decisions

**UI**: `<SimulationPreview>` component.

### PHASE 6: Safety Guardrails

**Never auto-execute when**:
1. Confidence below policy threshold
2. Irreversible + high risk
3. New domain category unseen

These guardrails are enforced in `makeDecision()`.

### PHASE 7: Policy UI

**Human-language statements**:
- "Handle small subscriptions automatically"
- "Always ask for refunds above £50"
- "Never cancel streaming services"

**UI**: `<PolicyManager>` component with simple toggles and inputs.

## Database Schema

See `supabase/migrations/114_policy_brain.sql`:
- `user_policies`: User-defined decision rules
- `decision_exceptions`: Domain-specific overrides
- `policy_learning`: Approval tracking for suggestions

## Usage

### Making Decisions

```typescript
import { makeDecision } from '@/lib/policy/decision-engine'

const decision = await makeDecision({
  userId,
  category: 'subscriptions',
  domain: 'netflix.com',
  actionType: 'cancel_subscription',
  riskLevel: 'medium',
  confidence: 'very_likely',
  reversible: true,
})
```

### Recording Approvals

```typescript
import { recordApproval } from '@/lib/policy/learning-adjustments'

await recordApproval(userId, 'subscriptions', 'cancel_subscription')
```

### Creating Exceptions

```typescript
import { createException } from '@/lib/policy/decision-exceptions'

await createException(
  userId,
  'netflix.com',
  'subscriptions',
  'never',
  'User wants to keep Netflix'
)
```

## Integration Points

1. **Browser Operator** (`lib/executeos/browser-operator.ts`):
   - Calls `makeDecision()` before submit actions
   - Records approvals for learning
   - Respects policy decisions

2. **Execution Policy** (`lib/executeos/execution-policy.ts`):
   - Integrates policy brain into execution mode determination
   - Replaces static approval requirements with policy decisions

3. **UI Components**:
   - `<PolicyManager>`: Set policies
   - `<LearningSuggestion>`: Show suggestions
   - `<SimulationPreview>`: Show retrospective decisions

## Safety Guarantees

1. **Never auto-execute unsafe actions**: Guardrails prevent dangerous auto-execution
2. **Policy overrides**: User policy always respected
3. **Exception memory**: User corrections prevent repeating mistakes
4. **Learning suggestions**: System learns but never forces changes
5. **Transparency**: Simulation preview shows how policy would decide

## Future Enhancements

- Time-based policies (e.g., "only auto-execute on weekdays")
- Amount-based policies (e.g., "auto-execute refunds under $10")
- Category-specific confidence thresholds
- Policy templates for common use cases
- Bulk policy updates
