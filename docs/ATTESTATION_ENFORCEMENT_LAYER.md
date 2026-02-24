# EXECUTIONOS — ATTESTATION & ENFORCEMENT LAYER

## Overview

The Attestation & Enforcement Layer makes ExecutionOS outputs externally verifiable operational truth. Third parties can cryptographically verify attestations and act upon them without human confirmation.

## Core Principles

1. **Cryptographic Signatures**: All attestations are cryptographically signed
2. **Public Verification**: Anyone can verify attestations without authentication
3. **Webhook Subscriptions**: Counterparties can subscribe to operational truth
4. **Machine-Readable**: Structured confirmations for vendors
5. **Immutable After Issuance**: Attestations cannot be modified
6. **Revocable**: Attestations can be revoked on contradiction

## Components

### 1. Attestation Model (`lib/attestation/attestation-model.ts`)

Core attestation entity:
- `subjectType`: invoice, renewal, refund, ticket, commitment, guarantee
- `subjectReference`: Reference to the subject (run ID, commitment ID, etc.)
- `statement`: Human-readable statement
- `confidenceLevel`: 0-1 confidence score
- `verificationStrategies`: Array of verification strategies used
- `evidenceHashes`: Array of evidence hash references
- `signature`: Cryptographic signature (RSA-SHA256)
- `signingKeyId`: Reference to signing key
- `revocable`: Whether attestation can be revoked
- `revokedAt`: Revocation timestamp if revoked

**Key Functions:**
- `createAttestation()`: Create and sign attestation
- `getAttestation()`: Get attestation by ID
- `revokeAttestation()`: Revoke attestation
- `verifyAttestationSignature()`: Verify cryptographic signature
- `getAttestationStatus()`: Get status (valid, expired, revoked)

### 2. Public Verification Endpoint (`app/api/verify/[attestationId]/route.ts`)

Public endpoint (no auth required):
- Returns attestation statement
- Returns status (valid, expired, revoked)
- Returns protocol compliance status
- Returns cryptographic signature verification
- Returns timestamp

**Usage:**
```
GET /api/verify/{attestationId}
```

### 3. Webhook Delivery (`lib/attestation/webhook-delivery.ts`)

Live status webhooks for counterparties:
- **Event Types:**
  - `attestation.issued`
  - `attestation.revoked`
  - `commitment.violated`
  - `guarantee.degraded`
  - `guarantee.restored`

- **Features:**
  - Signed payloads (HMAC-SHA256)
  - Replay protection (timestamp)
  - Retry logic (exponential backoff)
  - Delivery tracking

**Key Functions:**
- `deliverWebhookEvent()`: Deliver webhook event
- `createWebhookSignature()`: Create HMAC signature
- `notifyAttestationEvent()`: Notify subscribers
- `createWebhookSubscription()`: Create subscription

### 4. Enforcement Confirmations (`lib/attestation/enforcement-confirmation.ts`)

Machine-readable confirmations for vendors:
- **Confirmation Types:**
  - `invoice_received_confirmed`
  - `renewal_cancelled_confirmed`
  - `refund_acknowledged`
  - `ticket_received_confirmed`
  - `commitment_fulfilled_confirmed`
  - `guarantee_maintained_confirmed`

- **Structured Data:**
  - Attestation ID
  - Subject type and reference
  - Statement and confidence
  - Verification strategies
  - Evidence hashes

**Key Functions:**
- `createEnforcementConfirmation()`: Create confirmation
- `generateStructuredConfirmation()`: Generate structured data

### 5. Attestation Lifecycle (`lib/attestation/attestation-lifecycle.ts`)

Manages attestation lifecycle:
- **Issuance Rules:**
  - Every guarantee success can emit attestation
  - Every commitment fulfillment emits attestation
  - Expiration based on commitment window (30-90 days)

- **Revocation Rules:**
  - Revocation occurs on contradiction
  - Replacement supersedes previous attestation
  - Expiration automatically revokes

**Key Functions:**
- `issueAttestationForGuarantee()`: Issue for guarantee success
- `issueAttestationForCommitment()`: Issue for commitment fulfillment
- `revokeAttestationOnContradiction()`: Revoke on contradiction
- `replaceAttestation()`: Replace with new attestation
- `expireOldAttestations()`: Expire old attestations

### 6. UI Component (`components/attestation/attestation-badge.tsx`)

Shows formal confirmations:
- "ExecutionOS has formally confirmed this outcome"
- Link to verification endpoint
- Badge styling

## Database Schema

### `attestation_signing_keys`
Rotatable signing keys:
- Key type (HMAC, RSA, Ed25519)
- Public key
- Encrypted private key
- Key ID (unique identifier)
- Active status
- Rotation timestamps

### `attestations`
Attestation records:
- Organization, protocol, subject
- Statement, confidence level
- Verification strategies, evidence hashes
- Signature, signing key ID
- Issuance and expiration timestamps
- Revocation information

### `attestation_revocations`
Revocation history:
- Attestation ID
- Revocation reason
- Revoked by user
- Revocation timestamp

### `webhook_subscriptions`
Webhook subscriptions:
- Organization, subscriber organization
- Webhook URL, event types
- Secret for signing
- Delivery tracking

### `webhook_deliveries`
Delivery tracking:
- Subscription ID, event type
- Payload, signature
- Status (pending, delivered, failed, retrying)
- Retry count, next retry time

### `enforcement_confirmations`
Machine-readable confirmations:
- Attestation ID
- Confirmation type
- Structured data
- Delivery method
- Acknowledgment timestamp

## API Endpoints

### `/api/verify/[attestationId]`
Public verification endpoint:
- `GET`: Verify attestation (no auth required)
- Returns statement, status, signature verification

### `/api/org/[id]/webhooks`
Webhook subscriptions:
- `GET`: Get subscriptions
- `POST`: Create subscription

### `/api/cron/webhook-delivery`
Webhook delivery CRON:
- Retries failed deliveries
- Processes pending deliveries

## Integration Points

### Commitment Integration
- Issues attestation when commitment fulfilled
- Creates enforcement confirmation
- Notifies webhook subscribers

### Guarantee Integration
- Issues attestation when guarantee maintained
- Notifies webhook subscribers

### Revocation Integration
- Revokes attestation on contradiction
- Notifies webhook subscribers
- Records revocation history

## Workflow

1. **Issuance**: System issues attestation for successful outcome
2. **Signing**: Attestation cryptographically signed
3. **Notification**: Webhook subscribers notified
4. **Confirmation**: Enforcement confirmation created
5. **Verification**: Third party verifies attestation
6. **Action**: Third party acts based on attestation
7. **Revocation**: Attestation revoked if contradiction found

## Example Flow

1. **Commitment Fulfilled**: Monthly invoice commitment fulfilled
2. **Attestation Issued**: System issues attestation
3. **Signed**: Attestation cryptographically signed
4. **Confirmation**: Enforcement confirmation created
5. **Webhook**: Subscribers notified via webhook
6. **Verification**: Vendor verifies attestation at `/api/verify/{id}`
7. **Action**: Vendor updates their system based on attestation
8. **Trust**: Vendor trusts ExecutionOS attestation without human confirmation

## Cryptographic Details

### Signing
- **Algorithm**: RSA-SHA256
- **Key Size**: 2048 bits
- **Format**: PEM
- **Rotation**: Keys can be rotated

### Webhook Signing
- **Algorithm**: HMAC-SHA256
- **Payload**: `{timestamp}.{body}`
- **Header**: `X-ExecutionOS-Signature`
- **Replay Protection**: Timestamp validation

## Done When

A third-party system can:
1. Receive an ExecutionOS attestation
2. Verify it cryptographically
3. Act without human confirmation
