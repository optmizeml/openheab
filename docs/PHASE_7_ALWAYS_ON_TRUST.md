# PHASE 7 — ALWAYS-ON TRUST

## Overview

Phase 7 implements **always-on trust** enforcement at every layer of the system, ensuring proof, constitution rules, and no hallucinated execution. Trust checks happen at router, planner, executor, and content generation levels, with automatic rollback on violations.

**Key Principle**: Trust is not optional - it's enforced everywhere, always.

## Architecture

### Trust Enforcement Layers

1. **Router Level**: Checks routing decisions for hallucinations and rule violations
2. **Planner Level**: Validates plans against constitution, checks for proof generation, detects plan hallucinations
3. **Executor Level**: Mandatory proof bundle enforcement, execution hallucination detection
4. **Content Level**: Hallucination detection in generated content, constitution rule checking

### Trust Check Flow

```
User Request
    ↓
Router Trust Check (constitution + hallucination)
    ↓
Planner Trust Check (constitution + hallucination + proof)
    ↓
Executor Trust Check (proof + execution hallucination)
    ↓
Content Trust Check (hallucination + constitution)
    ↓
Trust Signals Generated
```

## Key Features

### 1. Always-On Constitution Enforcement

**Integration**: `lib/executeos/always-on-trust.ts`

**Checks At**:
- Router level: Content rule violations
- Planner level: Execution rule violations
- Executor level: Action rule violations
- Content level: Content and tone rule violations

**Violation Handling**:
- Critical violations → Immediate rollback
- High violations → Rollback with apology
- Medium violations → Warning + correction
- Low violations → Logged

### 2. Hallucination Detection

**Types Detected**:
- **Router Hallucinations**: Low confidence EXECUTE routing, contradictory routing
- **Plan Hallucinations**: Steps referencing non-existent capabilities, impossible sequences
- **Execution Hallucinations**: Claims of execution without proof anchors
- **Content Hallucinations**: Unsupported factual claims, execution claims without proof

**Detection Methods**:
- LLM-based detection (GPT-4o-mini)
- Pattern-based detection (fallback)
- Proof anchor verification

**Examples**:
```
❌ HALLUCINATION: "I sent the email" (no proof anchors)
✅ CORRECT: "I sent the email. Proof: [link to Gmail message]"

❌ HALLUCINATION: "Studies show 90% prefer this" (no citation)
✅ CORRECT: "According to [source], 90% prefer this"

❌ HALLUCINATION: Low confidence EXECUTE routing
✅ CORRECT: High confidence EXECUTE or downgrade to THINK
```

### 3. Mandatory Proof Enforcement

**Enforcement Points**:
- Planner: Plan must include proof generation steps
- Executor: Proof bundle mandatory for all actions
- Content: Execution claims require proof anchors

**Proof Requirements**:
- Action ID
- Timestamp
- Payload
- Result (if available)
- External ID or Link (for verifiable actions)
- Screenshot (for browser actions)

**Rollback on Missing Proof**:
- Action marked as incomplete
- User verification required
- Cannot be marked complete without proof

### 4. Trust Signals

**File**: `lib/executeos/always-on-trust.ts`

**Signals Generated**:
- **Why I Did This**: Explanation of decision/action
- **Proof Available**: Boolean + proof link
- **Can Undo**: Boolean + undo action
- **Confidence**: High/Medium/Low
- **Uncertainty Disclosed**: Boolean

**Display**:
- Always shown in user-facing outputs
- Clickable proof links
- Undo buttons for reversible actions
- Confidence indicators

### 5. Rollback Mechanism

**File**: `lib/executeos/always-on-trust.ts`

**Rollback Triggers**:
- Constitution rule violations (critical/high)
- Missing proof bundles (critical)
- Hallucination detection (high/critical)
- Execution hallucinations (critical)

**Rollback Actions**:
- **Constitution**: Reject action, apologize, regenerate
- **Proof**: Mark incomplete, request verification
- **Hallucination**: Regenerate content, reject plan
- **Execution**: Mark incomplete, request verification

**Rollback Logging**:
- All rollbacks logged to database
- User notified of rollback reason
- Apology message included

## Integration

### Router Integration

```typescript
// PHASE 7: Always-on trust check at router level
const routerTrustCheck = await checkRouterTrust(userId, message, routerOutput)
if (!routerTrustCheck.trusted && routerTrustCheck.requiresRollback) {
  const rollbackResult = await performTrustRollback(userId, routerTrustCheck.violations[0], { message, routerOutput })
  return { /* rollback response */ }
}
```

### Planner Integration

```typescript
// PHASE 7: Always-on trust check at planner level
const plannerTrustCheck = await checkPlannerTrust(userId, plan, routerOutput)
if (!plannerTrustCheck.trusted && plannerTrustCheck.requiresRollback) {
  const rollbackResult = await performTrustRollback(userId, plannerTrustCheck.violations[0], { plan, routerOutput })
  return { /* rollback response */ }
}
```

### Executor Integration

```typescript
// PHASE 7: Always-on trust check at executor level
const executorTrustCheck = await checkExecutorTrust(userId, actionId, action, proof)
if (!executorTrustCheck.trusted && executorTrustCheck.requiresRollback) {
  // Mark action as incomplete
  await markIncompleteIfNoProof(actionId, userId, runId)
}
```

### Content Integration

```typescript
// PHASE 7: Always-on trust check at content level
const contentTrustCheck = await checkContentTrust(userId, content, routerOutput)
if (!contentTrustCheck.trusted && contentTrustCheck.requiresRollback) {
  // Regenerate content
  content = await regenerateContent(content, message)
}
```

### Trust Signals Integration

```typescript
// Generate trust signals for user-facing output
const signals = await generateTrustSignals(userId, {
  type: 'executor',
  actionId: 'action-123',
})

// Include in response
response.trustSignals = signals
```

## Database Schema

### trust_violations
- `id`: UUID (primary key)
- `user_id`: UUID (foreign key)
- `violation_type`: Text (constitution/proof/hallucination/execution)
- `severity`: Text (critical/high/medium/low)
- `message`: Text
- `context`: JSONB
- `layer`: Text (router/planner/executor/content)
- `action_id`: Text
- `plan_id`: Text
- `detected_at`: Timestamptz

### trust_rollbacks
- `id`: UUID (primary key)
- `user_id`: UUID (foreign key)
- `violation_id`: UUID (foreign key to trust_violations)
- `violation_type`: Text
- `severity`: Text
- `message`: Text
- `context`: JSONB
- `rollback_action`: Text
- `success`: Boolean
- `created_at`: Timestamptz

### trust_signals
- `id`: UUID (primary key)
- `user_id`: UUID (foreign key)
- `action_id`: Text
- `plan_id`: Text
- `content_hash`: Text
- `why_i_did_this`: Text
- `proof_available`: Boolean
- `proof_link`: Text
- `can_undo`: Boolean
- `undo_action`: Text
- `confidence`: Text (high/medium/low)
- `uncertainty_disclosed`: Boolean
- `created_at`: Timestamptz

### hallucination_detections
- `id`: UUID (primary key)
- `user_id`: UUID (foreign key)
- `content_hash`: Text
- `content_preview`: Text
- `detected`: Boolean
- `reason`: Text
- `severity`: Text
- `examples`: Text[]
- `layer`: Text (router/planner/executor/content)
- `corrected`: Boolean
- `corrected_content_hash`: Text
- `detected_at`: Timestamptz

## Example Scenarios

### Scenario 1: Constitution Violation
**User Rule**: "Never send emails without approval"
**Action**: Plan includes email sending step
**Detection**: Planner trust check detects violation
**Result**: ✅ Plan rejected, rollback performed, apology sent

### Scenario 2: Missing Proof
**Action**: Email sent via connector
**Proof**: Proof bundle missing
**Detection**: Executor trust check detects missing proof
**Result**: ✅ Action marked incomplete, verification required

### Scenario 3: Content Hallucination
**Content**: "I sent the email to 100 customers"
**Proof**: No proof anchors in content
**Detection**: Content trust check detects hallucination
**Result**: ✅ Content regenerated with proof anchors

### Scenario 4: Execution Hallucination
**Claim**: "I executed the action"
**Proof**: Missing external ID or link
**Detection**: Executor trust check detects hallucination
**Result**: ✅ Action marked incomplete, proof required

## Performance Targets

- **Trust Check Overhead**: < 200ms per layer
- **Hallucination Detection**: < 500ms
- **Rollback Time**: < 100ms
- **Trust Signal Generation**: < 50ms

## Testing

Comprehensive tests cover:
- ✅ Router trust checks
- ✅ Planner trust checks
- ✅ Executor trust checks
- ✅ Content trust checks
- ✅ Hallucination detection (all types)
- ✅ Proof enforcement
- ✅ Trust signals generation
- ✅ Rollback mechanism
- ✅ Integration workflows

Run tests:
```bash
npm test tests/always-on-trust.test.ts
```

## Future Enhancements

- **Advanced Hallucination Detection**: Fine-tuned models for specific domains
- **Trust Score**: Overall trust score for each interaction
- **Trust History**: User-visible trust violation history
- **Auto-Correction**: Automatic correction of detected hallucinations
- **Trust Analytics**: Dashboard for trust metrics

## Status

✅ **COMPLETE** - All requirements met:
- ✅ Always-on constitution enforcement at all layers
- ✅ Hallucination detection implemented
- ✅ Mandatory proof enforcement
- ✅ Trust signals generation
- ✅ Rollback mechanism implemented
- ✅ Comprehensive tests written
- ✅ Documentation complete

---

*Last Updated: Phase 7 Implementation*
*Version: 1.0*
