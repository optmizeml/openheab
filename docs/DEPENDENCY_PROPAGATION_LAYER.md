# EXECUTIONOS — DEPENDENCY PROPAGATION LAYER

## Overview

Make software systems safer, faster, and cheaper when they require ExecutionOS verification, and progressively worse when they do not. ExecutionOS naturally spreads through operational dependency chains.

## Core Principles

1. **Verified Workflows**: Systems declare workflows that REQUIRE verification; vendors can enforce ExecutionOS usage.
2. **Fallback Cost Model**: Cost simulation for non-verified workflows (manual time, disputes, delay, errors) so "without ExecutionOS" has a clear price.
3. **Downstream Propagation**: When System A trusts ExecutionOS and sends data to System B, attach propagated reliance metadata (upstream proof, chain depth, inherited confidence).
4. **Requirement Signals**: Machine-readable headers (`X-ExecutionOS-Recommended`, `X-ExecutionOS-Required`, `X-ExecutionOS-Risk`) for gradual adoption.
5. **Network Trust Effect**: Multiple trusted systems relying on the same attestation increases acceptance confidence automatically.
6. **Industry Modes**: Vertical-specific verification standards (accounting, procurement, subscription, compliance).

## Components

### 1. Verified Workflows (`lib/propagation/verified-workflow.ts`)

- **VerifiedWorkflow**: system, workflowName, requiredAttestationTypes, minimumTrustTier, behaviorWithoutVerification (manual_review | delay | reject).
- **APIs**:
  - `POST /api/reliance/register-workflow` — Register or update a workflow that requires verification.
  - `GET /api/reliance/workflow-requirements/{workflow}` — Get requirements for a workflow (e.g. `vendor-name/invoice-approval`).

### 2. Fallback Cost Model (`lib/propagation/fallback-cost.ts`)

- **calculateFallbackCost(systemName, workflowName)**:
  - expected manual handling time
  - historical dispute probability
  - operational delay
  - error likelihood
- **API**: `GET /api/reliance/operational-cost?system=...&workflow=...`
- **Response**: "Without ExecutionOS verification this workflow costs ~X more per request".

### 3. Downstream Propagation (`lib/propagation/reliance-chain.ts`)

- **RelianceChain**: rootAttestationId, chainDepth, upstreamVerificationProof, inheritedConfidence, downstreamSystem, downstreamWorkflow.
- **APIs**:
  - `POST /api/reliance/chain` — Create a reliance chain entry (System B records that it received verified data from upstream).
  - `GET /api/reliance/chain/{id}` — Get chain by id. Systems can trust upstream verified data without re-checking.

### 4. Requirement Signals (`lib/propagation/requirement-signals.ts`)

- Response headers on relevant reliance/verify APIs:
  - `X-ExecutionOS-Recommended: true | false`
  - `X-ExecutionOS-Required: true | false`
  - `X-ExecutionOS-Risk: low | medium | high`
- Allows gradual adoption pressure instead of breaking workflows.

### 5. Network Trust Effect (`lib/propagation/network-trust.ts`)

- **calculateNetworkTrustBoost(attestationId, trustedSystems)** — If multiple trusted systems rely on the same attestation, return a confidence boost (e.g. up to +15%).
- **recordAttestationReliance** — Record when a system relies on an attestation (used when creating reliance chains).
- **API**: `GET /api/reliance/network-trust?attestationId=...&trustedSystems=...`
- Integrated into conditional decision: approval confidence is increased when network trust boost applies.

### 6. Industry Modes (`lib/propagation/industry-modes.ts`)

- **Modes**: accounting_mode, procurement_mode, subscription_mode, compliance_mode.
- Each defines required guarantees, acceptable risk thresholds, and required attestation types.
- **APIs**:
  - `GET /api/reliance/industry-modes` — List modes.
  - `GET /api/reliance/industry-modes?mode=accounting_mode` — Get one mode.
  - `POST /api/reliance/industry-modes/check` — Check compliance (modeKey, attestationTypesPresent, riskScore, guaranteesPresent).

## Database Schema (127_dependency_propagation.sql)

- **verified_workflows** — System/workflow requirements.
- **fallback_cost_metrics** — Historical cost metrics per system/workflow.
- **reliance_chains** — Downstream propagation records.
- **attestation_reliance_counts** — Count of systems relying on each attestation (for network trust).
- **industry_modes** — Vertical-specific standards (with defaults).

## Integration Points

- **Verify endpoint** (`/api/verify/[attestationId]`): Adds requirement headers to response.
- **Conditional decision** (`/api/reliance/conditional-decision`): Adds requirement headers; uses **network trust boost** to increase acceptance confidence when multiple trusted systems rely on the same attestation.
- **Reliance chain creation** (`POST /api/reliance/chain`): Calls **recordAttestationReliance** so network trust can be computed.

## Done When

A system integrating ExecutionOS causes its connected systems to prefer or require ExecutionOS automatically. ExecutionOS spreads because software optimizes for reliability.
