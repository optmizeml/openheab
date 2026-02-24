# EXECUTIONOS — RELIANCE LAYER

## Overview

The Reliance Layer allows external systems to require ExecutionOS attestations before accepting operational state changes. ExecutionOS becomes an operational precondition.

## Core Principles

1. **Assertion Policies**: Define when attestations are required
2. **Reliance Tokens**: Short-lived JWT tokens for third-party verification
3. **Handshake Protocol**: Standard flow for third-party systems
4. **Challenge Mode**: External systems can challenge state
5. **Revocation Stream**: Instant invalidation notifications
6. **Dependency Contracts**: Systems declare their requirements
7. **Workflow Blocking**: Systems can refuse workflows without attestations

## Components

### 1. Assertion Policies (`lib/reliance/assertion-policy.ts`)

Define when attestations are required:
- `policyType`: inbound (for incoming operations) or outbound (for outgoing operations)
- `subjectType`: invoice, renewal, refund, ticket, commitment, guarantee
- `requirement`: must_have_valid_attestation, must_have_recent_attestation, must_be_protocol_compliant
- `validityWindowSeconds`: For recent attestation requirement
- `enforcementMode`: block, warn, observe

**Key Functions:**
- `createAssertionPolicy()`: Create policy
- `getActivePolicies()`: Get policies for organization
- `checkPolicyRequirement()`: Check if operation meets requirements

### 2. Reliance Tokens (`lib/reliance/reliance-token.ts`)

Short-lived JWT tokens for third-party verification:
- 5-10 minute validity
- Contains attestation hash, organization fingerprint
- Signed with HMAC-SHA256
- Tracked in database for revocation

**Key Functions:**
- `generateRelianceToken()`: Generate token
- `verifyRelianceToken()`: Verify token
- `revokeRelianceToken()`: Revoke token

### 3. Reliance Handshake (`lib/reliance/reliance-handshake.ts`)

Standard handshake flow:
1. System requests operation
2. ExecutionOS returns required attestation requirement
3. Third party requests reliance token
4. Third party validates token
5. Operation proceeds

**Key Functions:**
- `processHandshake()`: Process handshake request
- `getAttestationRequirements()`: Get requirements for operation

### 4. Challenge Mode (`lib/reliance/challenge-mode.ts`)

External systems can challenge state:
- "Prove invoice collected for May"
- ExecutionOS locates attestation
- Verifies validity
- Responds with signed result

**Key Functions:**
- `processChallenge()`: Process challenge request
- Supports: prove_invoice, prove_renewal, prove_refund, prove_ticket, prove_commitment, prove_guarantee

### 5. Revocation Stream (`lib/reliance/revocation-stream.ts`)

Persistent revocation stream:
- SSE/WebSocket endpoint for revocations
- Subscribers receive invalidation instantly
- Third parties must treat revoked attestations as undone

**Key Functions:**
- `broadcastRevocation()`: Broadcast revocation to stream
- `getRecentRevocations()`: Get recent revocations

### 6. Dependency Contracts (`lib/reliance/dependency-contract.ts`)

Systems declare their requirements:
- `systemName`: Name of dependent system
- `requiredAttestationTypes`: Array of required types
- `protocolMinimumVersion`: Minimum protocol version
- `revocationHandlingMode`: revert, notify, ignore

**Key Functions:**
- `createDependencyContract()`: Create contract
- `getDependencyContracts()`: Get contracts
- `checkDependencyContract()`: Check if operation meets contract

## Database Schema

### `assertion_policies`
Policy definitions:
- Organization, policy type, subject type
- Requirement type, validity window
- Enforcement mode

### `reliance_tokens`
Token tracking:
- Organization, attestation
- Audience, token hash
- Expiration, revocation

### `reliance_challenges`
Challenge tracking:
- Challenger system, challenge type
- Challenge query, response status
- Attestation found

### `dependency_contracts`
System requirements:
- System name, required types
- Protocol minimum version
- Revocation handling mode

### `reliance_policy_checks`
Policy enforcement tracking:
- Policy ID, subject
- Check result, attestation ID

## API Endpoints

### `/api/reliance/token`
Generate reliance token:
- `POST`: Generate token for attestation
- Requires: attestationId, audience, validityMinutes

### `/api/reliance/verify-token`
Verify reliance token (public):
- `POST`: Verify token
- Returns: valid, payload, reason

### `/api/reliance/handshake`
Handshake protocol:
- `POST`: Process handshake
- Returns: requirements, token if available

### `/api/reliance/challenge`
Challenge mode:
- `POST`: Challenge state
- Returns: found, attestation details

### `/api/reliance/revocations`
Revocation stream:
- `GET`: Get recent revocations
- Query param: since (timestamp)

### `/api/org/[id]/reliance/policies`
Assertion policies:
- `GET`: Get policies
- `POST`: Create policy or check requirement

### `/api/org/[id]/reliance/contracts`
Dependency contracts:
- `GET`: Get contracts
- `POST`: Create contract

## Integration Points

### Execution Engine Integration
- Checks policies before marking operations complete
- Blocks or warns based on enforcement mode
- Records policy checks

### Attestation Integration
- Issues attestations for successful operations
- Revokes attestations on contradiction
- Broadcasts revocations to stream

### Webhook Integration
- Notifies subscribers of revocations
- Delivers revocation events

## Workflow

1. **Policy Definition**: Organization defines assertion policies
2. **Operation Request**: Third party requests operation
3. **Policy Check**: ExecutionOS checks if attestation required
4. **Attestation Check**: Checks if valid attestation exists
5. **Token Generation**: Generates reliance token if attestation valid
6. **Third Party Verification**: Third party verifies token
7. **Operation Proceeds**: Operation proceeds if token valid
8. **Revocation Handling**: If attestation revoked, operation reverted

## Example Flow

1. **Policy**: "Outbound invoice operations require valid attestation"
2. **Operation**: Third party requests invoice processing
3. **Check**: ExecutionOS checks policy → attestation required
4. **Attestation**: System finds valid invoice attestation
5. **Token**: Generates 10-minute reliance token
6. **Verification**: Third party verifies token at `/api/reliance/verify-token`
7. **Processing**: Third party processes invoice based on attestation
8. **Revocation**: If attestation revoked, third party reverts operation

## Handshake Protocol

**Step 1: Request Operation**
```
POST /api/reliance/handshake
{
  "organizationId": "...",
  "subjectType": "invoice",
  "subjectReference": "invoice-123",
  "audience": "vendor-system"
}
```

**Step 2: Get Requirements**
```json
{
  "requiresAttestation": true,
  "policyRequirements": [
    {
      "requirement": "must_have_valid_attestation",
      "enforcementMode": "block"
    }
  ]
}
```

**Step 3: Request Token**
```
POST /api/reliance/token
{
  "attestationId": "...",
  "audience": "vendor-system"
}
```

**Step 4: Verify Token**
```
POST /api/reliance/verify-token
{
  "token": "..."
}
```

**Step 5: Process Operation**
Third party processes operation based on verified attestation.

## Challenge Protocol

**Challenge Request**
```
POST /api/reliance/challenge
{
  "organizationId": "...",
  "challengerSystem": "vendor-system",
  "challengeType": "prove_invoice",
  "challengeQuery": {
    "month": "2024-05",
    "vendor": "example.com"
  }
}
```

**Challenge Response**
```json
{
  "found": true,
  "attestationId": "...",
  "statement": "Invoice collected for May 2024",
  "status": "valid",
  "signatureValid": true,
  "issuedAt": "...",
  "evidenceHashes": [...]
}
```

## Revocation Stream

**Subscribe to Revocations**
```
GET /api/reliance/revocations?since=2024-01-01T00:00:00Z
```

**Response**
```json
{
  "revocations": [
    {
      "attestationId": "...",
      "revokedAt": "...",
      "revocationReason": "Contradiction found",
      "organizationId": "..."
    }
  ]
}
```

## Done When

Another software system can:
1. Refuse to process a workflow until ExecutionOS attests it
2. Automatically revert if attestation is revoked
