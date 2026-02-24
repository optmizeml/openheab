# Proof & Compliance Lock

## Overview

Ensures all external actions produce proof bundles and require approvals when needed.

## Proof Bundle

Every external action produces a proof bundle containing:

- **Action summary**: What was done
- **Timestamps**: When it was done
- **External IDs/links**: Verification anchors
- **Screenshots**: Visual proof (if browser)
- **Approval status**: Whether approval was obtained

### Structure

```typescript
interface ProofBundle {
  actionId: string
  timestamp: string
  action: string
  category: string
  connector: string
  isFallback: boolean
  proof: ConnectorProof
  compliance: {
    requiresApproval: boolean
    approved: boolean
    approvedAt?: string
    approvedBy?: string
  }
  summary: {
    what: string
    when: string
    where: string
    proof: string[]
  }
}
```

## Compliance Modes

### Safe Mode (Default)

**Settings**:
- Approval required for all external actions
- Conservative rate limits:
  - 50 emails per day
  - 20 actions per hour
- Screenshot proof for browser actions

**Use Case**: New users, high-risk tasks

### Power Mode

**Settings**:
- Approval only for high-risk actions
- Higher rate limits:
  - 200 emails per day
  - 100 actions per hour
- Faster execution

**Use Case**: Trusted users, established workflows

## Approval System

### When Approval is Required

1. **Action mapping says so**: `requiresApproval: true`
2. **Safe mode**: All external actions
3. **High-risk actions**: Always require approval

### Approval Flow

1. **Request created**: `action_approvals` table
2. **User notified**: In chat or UI
3. **User approves/rejects**: Via UI
4. **Action executes**: If approved
5. **Proof generated**: After execution

### Approval Check

```typescript
import { requiresApproval, requestApproval, checkApproval } from '@/lib/executeos/proof-compliance'

// Check if approval needed
const needsApproval = await requiresApproval(mapping, userId)

if (needsApproval) {
  // Request approval
  const { approvalId } = await requestApproval(actionId, action, category, payload, userId)
  
  // Wait for approval
  const approved = await checkApproval(actionId, userId)
  
  if (!approved) {
    throw new Error('Action not approved')
  }
}
```

## Proof Generation

### Automatic Proof

Every connector action automatically generates proof:

```typescript
const result = await connector.runAction(userId, action, payload)

// result.proof contains:
// - actionId
// - timestamp
// - action
// - payload
// - result
// - externalId (if available)
// - externalLink (if available)
// - screenshot (if browser)
```

### Proof Bundle Creation

```typescript
import { generateProofBundle } from '@/lib/executeos/proof-compliance'

const bundle = await generateProofBundle(
  actionId,
  action,
  category,
  connector.id,
  isFallback,
  proof,
  mapping,
  userId
)
```

## Formatting for Display

```typescript
import { formatProofBundle } from '@/lib/executeos/proof-compliance'

const formatted = formatProofBundle(bundle)
// Returns markdown-formatted string for chat display
```

## Database Schema

**Migration**: `027_proof_compliance.sql`

### Tables

1. **action_approvals**: Approval requests
2. **proof_bundles**: Complete proof bundles
3. **user_compliance**: User compliance settings

## Integration

### In Action Execution

```typescript
// Execute action
const result = await executeAction('crm', 'create_contact', payload, userId)

// Generate proof bundle
const bundle = await generateProofBundle(
  result.proof.actionId,
  'create_contact',
  'crm',
  connector.id,
  result.isFallback,
  result.proof,
  mapping,
  userId
)

// Display in chat
const message = formatProofBundle(bundle)
```

## Status

✅ **Complete**: Proof & Compliance Lock
- Proof bundle generation
- Approval system
- Compliance modes
- Database schema
- Integration

---

**File**: `lib/executeos/proof-compliance.ts`
