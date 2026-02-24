# Economic Lock-In Layer (ELIL)

## Overview
ExecutionOS transitions from automation system to **operational authority**. External systems depend on ExecutionOS verification to safely process money, approvals, and operational workflows. We are building **dependency**, not integrations.

## Implementation Summary

### SECTION 1: Authoritative State Model ✅
**Migration 135**:
- `authoritative_states`: Canonical state of reality per organization/subject (invoice, subscription, refund, contract, account_status, service_access). States: valid | invalid | pending | unknown | revoked. Includes confidence, verified_at, expires_at, verification_basis_json.
- `state_dependencies`: Which external systems depend on which subject types and minimum_confidence / required_state.

### SECTION 2: Decision Authority API ✅
- **POST /api/authority/check**
  - Input: `subject_type`, `subject_fingerprint`, `intended_action` (pay | renew | grant_access | close_ticket | cancel | refund | approve), optional `organization_id`, optional `external_system`.
  - Output: `allow` | `deny` | `review`, `risk_level`, `confidence`, `reason_code`, optional `reason`.
  - Rules: High confidence → allow; Contradiction → deny; Uncertain → review.
  - ExecutionOS acts as real-time operational oracle.

### SECTION 3: Pre-Transaction Guard ✅
- **POST /api/authority/pre-check**
  - Input: `external_system`, `intended_action`, `subject_type`, `subject_fingerprint`, optional `organization_id`.
  - Records intent in `transaction_intents` and returns same decision shape.
  - Example: Accounting system asks "Should we pay this invoice?" before money moves.

### SECTION 4: State Subscriptions ✅
- `external_subscriptions`: system_name, subject_type, callback_url, minimum_confidence.
- When authoritative state is upserted → `notifySubscriptions()` calls each subscriber’s callback_url with event payload (event, organization_id, subject_type, subject_fingerprint, state, confidence, at).

### SECTION 5: Dispute Protection ✅
- `dispute_resolution_cases`: Links to transaction_intent_id / authoritative_state_id, original_decision, contradiction_reason, remediation_steps, liability_status (open | acknowledged | resolved | escalated).
- `createDisputeResolutionCase()` and `updateDisputeStatus()` in `lib/authority/dispute.ts`.
- ExecutionOS participates in operational risk reduction when a prior allow is contradicted.

### SECTION 6: Confidence Economics ✅
- `lib/authority/confidence-economics.ts`:
  - `decision_confidence = verification_strength + historical_accuracy + network_consensus + blueprint_reliability + trust_tier` (weighted).
  - `computeDecisionConfidence(basis, options)`.
  - `getHistoricalAccuracy(organizationId)` from past transaction_intents vs dispute_resolution_cases.
  - `getTrustTier(organizationId)` from subscription plan (enterprise/pro → higher).
- Higher confidence → systems can skip manual review.

### SECTION 7: Done Condition ✅
Another software system can safely:
- Pay invoices
- Approve refunds
- Grant service access
- Close support cases  

**without human verification** when ExecutionOS has verified reality (authoritative state + high confidence). ExecutionOS becomes a **dependency layer** rather than just an automation tool.

## Key Files

- `supabase/migrations/135_authoritative_state.sql`
- `lib/authority/types.ts`
- `lib/authority/confidence-economics.ts`
- `lib/authority/authority-service.ts`
- `lib/authority/notify-subscriptions.ts`
- `lib/authority/dispute.ts`
- `app/api/authority/check/route.ts`
- `app/api/authority/pre-check/route.ts`

## Integration: Populating Authoritative State

When ExecutionOS verifies an outcome (e.g. subscription cancelled, invoice paid), call:

```ts
import { upsertAuthoritativeState } from '@/lib/authority/authority-service'

await upsertAuthoritativeState(
  organizationId,
  'subscription',  // subjectType
  subjectFingerprint,  // hash of subscription id or key
  'valid',  // or 'invalid' / 'revoked' etc.
  {
    independenceClasses: ['ui_state', 'time_delayed_recheck'],
    classCount: 2,
    verificationStrength: 0.9,
  }
)
```

Subscribers are then notified automatically. External systems can rely on POST /api/authority/check or POST /api/authority/pre-check before executing money or approval workflows.
