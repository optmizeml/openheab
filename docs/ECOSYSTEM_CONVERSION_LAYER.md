# EXECUTIONOS — ECOSYSTEM CONVERSION LAYER

## Overview

The Ecosystem Conversion Layer makes third parties financially and operationally safer when they depend on ExecutionOS attestations. ExecutionOS reduces risk for counterparties, not just verifies work.

## Core Principles

1. **Risk Reduction**: Calculate and communicate expected risk reduction for counterparties
2. **Conditional Acceptance**: Provide decision oracle for vendors to auto-approve verified actions
3. **Guaranteed Reversal**: Automatic remediation workflows when verified actions fail
4. **Standard Response Codes**: Machine-readable operational codes for deterministic behavior
5. **Safe Auto-Processing**: Skip manual review for trusted attestations
6. **Trust Tiers**: Organizations accumulate reliability scores over time
7. **Automatic Acceptance**: Vendors can safely accept requests automatically

## Components

### 1. Risk Reduction Scores (`lib/ecosystem/risk-reduction.ts`)

Calculates expected risk reduction for accepting requests with ExecutionOS attestations.

**Factors:**
- Attestation validity (30% reduction)
- Organization trust tier (20-40% reduction)
- Attestation confidence level (10-15% reduction)
- Protocol compliance (10% reduction)
- Counterparty historical accuracy (5% reduction)

**API:** `GET /api/reliance/risk-reduction`

### 2. Conditional Decision (`lib/ecosystem/conditional-decision.ts`)

Decision oracle for vendors to determine if they should approve, review, or reject requests.

**Decision Logic:**
- **Approve**: Trusted tier + ≥70% risk reduction OR Normal tier + ≥50% risk reduction
- **Review**: Moderate risk reduction (30-50%) OR unknown tier
- **Reject**: Invalid attestation, revoked, or fingerprint mismatch

**API:** `POST /api/reliance/conditional-decision`

### 3. Remediation Flows (`lib/ecosystem/remediation-flow.ts`)

Automatic remediation workflows when verified actions fail.

**Flow States:**
- `detected`: Contradiction detected
- `notified`: Counterparty notified
- `correcting`: Remediation in progress
- `corrected`: Corrected attestation created
- `failed`: Remediation failed

**API:** `GET /api/reliance/remediation-status` (get status)
**API:** `POST /api/reliance/remediation-status` (create corrected attestation)

### 4. Standard Response Codes (`lib/ecosystem/response-codes.ts`)

Machine-readable operational codes:

- **EOV-100**: Verified Fulfillment
- **EOV-200**: Verified Cancellation
- **EOV-300**: Verified Non-Occurrence
- **EOV-400**: Under Investigation
- **EOV-500**: Revoked

### 5. Safe Auto-Processing (`lib/ecosystem/auto-processing.ts`)

Determines if requests can skip manual review, confirmation emails, and human approval queues.

**Auto-Processing Criteria:**
- Trusted tier + ≥90% confidence: Skip all reviews
- Normal tier + ≥95% confidence: Skip manual review and approval queue

**API:** `POST /api/reliance/auto-process`

### 6. Trust Tiers (`lib/ecosystem/trust-tiers.ts`)

Organizations accumulate reliability scores based on:
- Revocation rate (40% weight)
- Successful guarantees (30% weight)
- Remediation speed (20% weight)
- Policy compliance (10% weight)

**Tiers:**
- **trusted**: Score ≥90, revocation <5%, remediation <24h
- **normal**: Score ≥70, revocation <10%
- **unknown**: Default for new organizations
- **flagged**: Score <50 OR revocation >20%

**API:** `GET /api/reliance/trust-tier/{organizationId}`

## Database Schema

### `counterparty_risk_profiles`
Tracks risk profiles for counterparty systems.

### `conditional_decisions`
Records vendor conditional acceptance decisions.

### `remediation_flows`
Tracks remediation workflows for failed verified actions.

### `organization_trust_tiers`
Tracks organization reliability scores and trust tiers.

### `attestation_outcomes`
Records outcomes of accepted attestations for risk profile updates.

## API Endpoints

### Risk Reduction
- `GET /api/reliance/risk-reduction?organizationId={id}&attestationId={id}&counterpartySystem={name}`

### Conditional Decision
- `POST /api/reliance/conditional-decision`
  ```json
  {
    "actionType": "invoice_collection",
    "attestationId": "...",
    "organizationFingerprint": "...",
    "counterpartySystem": "vendor-system"
  }
  ```

### Remediation Status
- `GET /api/reliance/remediation-status?flowId={id}`
- `POST /api/reliance/remediation-status`
  ```json
  {
    "flowId": "...",
    "correctedStatement": "...",
    "evidenceHashes": ["..."]
  }
  ```

### Trust Tier
- `GET /api/reliance/trust-tier/{organizationId}?recalculate=true`

### Auto-Processing
- `POST /api/reliance/auto-process`
  ```json
  {
    "organizationId": "...",
    "attestationId": "..."
  }
  ```

## Integration Points

### Attestation Lifecycle
When an attestation is revoked due to contradiction, a remediation flow is automatically created if a counterparty system is provided.

```typescript
// lib/attestation/attestation-lifecycle.ts
revokeAttestationOnContradiction(attestationId, reason, counterpartySystem)
```

### Outcome Tracking
When counterparties accept attestations, outcomes should be recorded:

```typescript
// lib/ecosystem/risk-reduction.ts
recordAttestationOutcome(attestationId, counterpartySystem, 'successful' | 'reversed' | 'incident_correlated')
```

## CRON Jobs

### Trust Tier Calculation
- **Endpoint**: `GET /api/cron/trust-tier-calculation`
- **Schedule**: Daily
- **Purpose**: Recalculate trust tiers for all organizations

## Workflow Example

1. **Vendor receives request with attestation**
   - Calls `POST /api/reliance/conditional-decision`
   - Receives decision: `approve` with `EOV-100` code

2. **Vendor auto-processes**
   - Calls `POST /api/reliance/auto-process`
   - Confirms can skip manual review

3. **Contradiction detected**
   - System calls `detectContradiction()`
   - Creates remediation flow
   - Notifies vendor via webhook

4. **Remediation**
   - Vendor checks status: `GET /api/reliance/remediation-status?flowId={id}`
   - System creates corrected attestation
   - Vendor updates records

## Done When

A vendor can safely accept operational requests automatically because ExecutionOS verified them. ExecutionOS reduces operational cost enough that ignoring it becomes irrational.
