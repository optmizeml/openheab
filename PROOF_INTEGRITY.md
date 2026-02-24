# Proof Bundle Enforcement & Integrity

## Overview

Mandatory proof bundles for all external actions with integrity checking.

## Enforcement

**File**: `lib/executeos/proof-enforcement.ts`

### Rules

1. **MANDATORY**: All external actions must produce proof bundle
2. **INCOMPLETE**: If proof cannot be produced, action is marked incomplete
3. **VERIFICATION**: User must verify incomplete actions
4. **NO AUTO-COMPLETE**: Actions without proof are never marked done automatically

## Proof Bundle Requirements

### Required Fields

- `actionId`: Unique identifier
- `timestamp`: When action occurred
- `action`: Action name
- `payload`: Input payload
- `result`: Output result (if available)
- `externalId`: External system ID (if available)
- `externalLink`: Link to external resource (if available)
- `screenshot`: Base64 screenshot (if browser)

### Integrity Hashes

- `payloadHash`: SHA-256 hash of payload
- `resultHash`: SHA-256 hash of result (if available)
- `screenshotHash`: SHA-256 hash of screenshot (if available)

## Enforcement Flow

### 1. Action Execution

```typescript
const result = await connector.runAction(userId, action, payload)
// result.proof contains ConnectorProof
```

### 2. Proof Bundle Generation

```typescript
const bundle = await generateProofBundle(
  actionId,
  action,
  category,
  connector.id,
  isFallback,
  result.proof,
  mapping,
  userId
)
```

### 3. Enforcement Check

```typescript
const enforcement = await enforceProofBundle(actionId, userId, result.proof)

if (enforcement.incomplete) {
  // Mark as incomplete
  await markIncompleteIfNoProof(actionId, userId, runId)
  // Request verification
  await requestVerification(actionId, userId, runId)
}
```

## Incomplete Actions

### When Action is Marked Incomplete

1. **No proof bundle**: Proof bundle not created
2. **Missing fields**: Proof missing required fields
3. **Storage failure**: Failed to store proof bundle
4. **No external ID**: Action executed but no verification anchor

### User Notification

```
⚠️ Action Incomplete

This action was executed but I couldn't verify it completed successfully.

Please verify:
- [Action description]
- [Expected outcome]

If it worked, mark as verified.
If it didn't, let me know and I'll retry.
```

## Verification Requests

**Table**: `verification_requests`

- `action_id`: Action that needs verification
- `run_id`: Associated run
- `status`: `pending` | `verified` | `failed`
- `verified_at`: When user verified
- `user_notes`: User's verification notes

## Integrity Checking

### Hash Generation

```typescript
const payloadHash = await generateHash(JSON.stringify(proof.payload))
const resultHash = proof.result ? await generateHash(JSON.stringify(proof.result)) : null
const screenshotHash = proof.screenshot ? await generateHash(proof.screenshot) : null
```

### Verification

```typescript
// Verify payload hasn't been tampered with
const currentHash = await generateHash(JSON.stringify(bundle.proof.payload))
if (currentHash !== bundle.proof.integrity.payloadHash) {
  // Integrity violation
}
```

## Database Schema

### verification_requests

```sql
CREATE TABLE verification_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  action_id TEXT NOT NULL,
  run_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'verified', 'failed')),
  verified_at TIMESTAMPTZ,
  user_notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Integration

### In Connector Actions

```typescript
// After action execution
const result = await connector.runAction(userId, action, payload)

// Generate proof bundle (mandatory)
const bundle = await generateProofBundle(...)

// Enforce proof bundle
const enforcement = await enforceProofBundle(actionId, userId, result.proof)

if (enforcement.incomplete) {
  // Never mark as done
  // Request user verification
}
```

### In Execution Engine

```typescript
// Before marking step as complete
const enforcement = await enforceProofBundle(stepId, userId)

if (!enforcement.hasProof) {
  // Mark as incomplete
  await markIncompleteIfNoProof(stepId, userId, runId)
  // Do NOT mark as complete
  return
}

// Only mark complete if proof exists
await markStepComplete(stepId)
```

## Status

✅ **Complete**: Proof Bundle Enforcement
- Mandatory proof bundles
- Integrity hashing
- Incomplete action handling
- Verification requests

---

**Files**:
- `lib/executeos/proof-compliance.ts` (updated)
- `lib/executeos/proof-enforcement.ts` (new)
