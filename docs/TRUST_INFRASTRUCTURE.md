# TRUST INFRASTRUCTURE LAYER

## Overview

The Trust Infrastructure Layer makes ExecutionOS safe, reversible, explainable, and accountable. It removes fear by providing guarantees, not just messaging.

## Core Principles

1. **Reversibility**: Every real-world change can be undone within a time window
2. **Explainability**: Every action has a human-readable explanation
3. **Accountability**: Immutable log of all changes
4. **Recovery**: Automatic recovery when verification fails
5. **Confidence**: Actions only proceed when confidence is above threshold

## Components

### PHASE 1: Action Safety Contract

**ActionRecord** tracks every real-world change:
- Reversibility information
- Reversal method and path
- Reversal window (time limit)
- Confidence level
- Proof (screenshots, receipts)

**Integration**: Automatically created when browser actions execute (clicks, submits).

### PHASE 2: Automatic Undo Window

**UndoWindow** component shows reversible actions with countdown timer.

**API**: `/api/trust/reversible-actions` and `/api/trust/undo`

Users can undo actions within the reversal window. After the window expires, actions become permanent.

### PHASE 3: Human-Readable Explanation Engine

**ActionExplanation** provides non-technical explanations:
- Why this worked
- What page confirmed it
- What signal matched
- What would have happened otherwise

No technical jargon, selectors, or internal details.

### PHASE 4: Pre-Action Risk Preview

**RiskPreview** shows risks before high-impact actions:
- What could go wrong
- Mitigation strategy
- Risk level (low/medium/high/critical)

High/critical risk actions require user approval before proceeding.

### PHASE 5: Accountability Log

**AccountabilityTimeline** displays immutable timeline:
- All changes ExecutionOS has made
- Verification status
- Reversibility status
- Proof availability

This is a permanent record users can audit years later.

### PHASE 6: Failure Guarantee

**RecoveryEngine** automatically enters recovery mode when verification fails:
1. Retry
2. Alternate path
3. Notify user
4. Suggest manual intervention

Never leaves ambiguous state.

### PHASE 7: Confidence Levels

Each action has confidence:
- `certain`: Proceed autonomously
- `very_likely`: Proceed with auto-approval
- `needs_review`: Require user approval

Autonomous actions only allowed when confidence is `certain` or `very_likely`.

## Database Schema

See `supabase/migrations/113_trust_infrastructure.sql`:
- `action_records`: All real-world changes
- `action_explanations`: Human-readable explanations
- `risk_previews`: Pre-action risk assessments
- `accountability_log`: Immutable timeline
- `recovery_actions`: Recovery attempts

## Usage

### Creating Action Records

```typescript
import { createActionRecord } from '@/lib/trust/action-records'

const record = await createActionRecord(runId, userId, {
  goalId,
  domain: 'example.com',
  actionType: 'cancel_subscription',
  actionDescription: 'Cancelled subscription on example.com',
  confidenceLevel: 'very_likely',
  proofJson: { screenshot, url },
})
```

### Showing Risk Preview

```typescript
import { showRiskPreview } from '@/lib/trust/risk-preview'

const preview = await showRiskPreview(runId, userId, 'submit_form', domain)
if (!preview.approved) {
  // Pause execution, wait for user approval
}
```

### Generating Explanations

```typescript
import { generateExplanation } from '@/lib/trust/explanation-engine'

await generateExplanation(actionRecordId, userId, {
  actionType: 'cancel_subscription',
  actionDescription: 'Cancelled subscription',
  domain: 'example.com',
  proofJson: { screenshot, url },
})
```

## UI Components

- `<UndoWindow>`: Shows reversible actions with undo button
- `<AccountabilityTimeline>`: Displays immutable log of all changes

## Integration Points

1. **Browser Operator** (`lib/executeos/browser-operator.ts`):
   - Creates action records for clicks/submits
   - Shows risk previews before submits
   - Verifies actions after completion
   - Generates explanations
   - Enters recovery mode on failure

2. **Execution Engine**: Can integrate action record creation for other capabilities (email, API calls, etc.)

## Safety Guarantees

1. **No irreversible actions without approval**: High-risk actions require explicit user approval
2. **Reversibility window**: Users can undo actions within the time window
3. **Automatic recovery**: System never leaves ambiguous state
4. **Full accountability**: Every change is logged permanently
5. **Human-readable explanations**: Users can audit decisions without technical knowledge

## Future Enhancements

- Integration with email sends (irreversible actions)
- Integration with API calls
- Enhanced recovery strategies
- User trust level adjustments based on successful outcomes
- Automated reversal execution (not just tracking)
