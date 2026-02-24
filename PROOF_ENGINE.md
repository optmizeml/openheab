# Proof Engine

## Overview

Unified receipts across all capability classes. Every task produces proof that it was handled.

## Proof Summary Structure

```typescript
interface ProofSummary {
  handled: string[]  // What was handled
  proof: string[]    // Proof items
  next: string[]     // 1-3 next actions
}
```

## Receipts by Capability Class

### Native Execution

**Receipts from actual events**:
- Sent email → Email receipt with message ID
- Created event → Calendar confirmation
- Updated sheet → Change log entry
- Any execution event → Receipt generated

**Proof Items**:
- Execution events logged
- Receipts generated
- System verification complete

### Assisted

**Receipts = Action Packets**:
- Step-by-step guidance
- Links to resources
- Button labels and actions
- Templates ready to use
- Exact steps to follow

**Proof Items**:
- Action packets provided
- Step-by-step guidance delivered
- X steps prepared
- Templates generated

**Next Actions**:
- Follow the provided steps
- Confirm completion when done

### Delegated

**Receipts = Structured Payloads**:
- Webhook JSON configuration
- Zapier step instructions
- API specification
- Script code
- Validation steps
- "What to paste where" instructions

**Proof Items**:
- Instructions generated
- Payload prepared
- Export format: [format]
- Validation steps provided

**Next Actions**:
- Execute using provided instructions
- Confirm when external system completes

### Cognitive

**Receipts = Delivered Output**:
- Final script
- Final plan
- Analysis results
- Advice delivered

**Proof Items**:
- Response generated
- Content delivered
- X artifacts created

## Proof Summary Message Format

```
**Handled:**
• [What was handled]

**Proof:**
• [Proof item 1]
• [Proof item 2]
• [Proof item 3]

**Next:**
• [Next action 1]
• [Next action 2]
```

## Implementation

**File**: `lib/executeos/proof-engine.ts`

**Key Functions**:
- `generateProofSummary()`: Generate proof summary for any task
- `generateNativeReceipt()`: Receipt for native execution
- `generateAssistedReceipt()`: Receipt for assisted execution
- `generateDelegatedReceipt()`: Receipt for delegated execution
- `generateCognitiveReceipt()`: Receipt for cognitive execution
- `formatProofSummaryMessage()`: User-friendly message format

**Integration**:
- Called in `conversation-handler.ts` after outcome contract generation
- Appended to all responses
- Stored with conversation turn

---

**Status**: ✅ Implemented
