# Outcome Contracts

## Overview

Every user request generates an **Outcome Contract** that defines what "done" looks like. This ensures every task ends with a measurable outcome and the system always defines "done".

## Structure

```typescript
interface OutcomeContract {
  outcomeGoal: string           // What success looks like
  acceptanceCriteria: string[]  // 3-7 checkboxes
  artifacts: Artifact[]         // What will be produced
  completionMethod: CompletionMethod
  estimatedCompletion?: string
  proofRequirements?: string[]
}
```

## Completion Methods

### 1. Self-Verifiable (THINK)

**Definition**: Completion is verified by chat output.

**Examples**:
- "Write a sales script" → Script appears in chat
- "Explain how X works" → Explanation appears in chat
- "Draft an email" → Draft appears in chat

**Verification**: User sees the output in chat

### 2. System-Verifiable (EXECUTE - Native)

**Definition**: Completion is verified by API/logs.

**Examples**:
- "Send email to john@example.com" → Email sent, receipt generated
- "Schedule meeting" → Calendar event created, confirmation received
- "Update spreadsheet" → Sheet updated, change logged

**Verification**: System generates receipts and logs events

### 3. User-Verifiable (EXECUTE - Assisted)

**Definition**: Completion requires user confirmation.

**Examples**:
- "Approve this document" → User approves, system confirms
- "Review these changes" → User reviews, marks complete
- "Sign this contract" → User signs, system records

**Verification**: User confirms completion

### 4. Third-Party-Verifiable (EXECUTE - Delegated)

**Definition**: Completion is verified by webhook/receipt from external system.

**Examples**:
- "Integrate with Salesforce" → Webhook confirms integration
- "Set up Zapier automation" → Zapier confirms setup
- "Connect to API" → API confirms connection

**Verification**: External system sends confirmation

## Rules by Mode

### THINK Mode

- Outcome contract exists
- Completion is `self_verifiable`
- Artifacts are content outputs (scripts, explanations, drafts)
- Proof: Content visible in chat

### PREPARE Mode

- Outcome contract includes artifacts (plans, checklists)
- Completion is `self_verifiable`
- Artifacts: Plans, checklists, structured outputs
- Proof: Plan visible in chat

### EXECUTE Mode

- Outcome contract includes verifiable events + receipts
- Completion is `system_verifiable`, `user_verifiable`, or `third_party_verifiable`
- Artifacts: Execution results, receipts, confirmations
- Proof: Events logged, receipts generated

## Artifacts

Artifacts are what will be produced:

- **script**: Text scripts (sales scripts, email drafts, etc.)
- **doc**: Documents (plans, SOPs, guides)
- **email_draft**: Email drafts ready to send
- **payload**: Structured data (webhook JSON, API specs)
- **plan**: Execution plans
- **checklist**: Action checklists
- **instructions**: Step-by-step instructions
- **other**: Other outputs

## Acceptance Criteria

3-7 specific checkboxes that prove completion:

Example for "Write TJR sales script":
- [ ] Sales script generated
- [ ] Script includes offer details
- [ ] Script includes objection handling
- [ ] Script is ready to use
- [ ] Script is formatted clearly

## Storage

Outcome contracts are stored with:
- Conversation turn metadata
- Execution run metadata
- Responsibility metadata

This allows:
- Tracking completion status
- Generating proof summaries
- Follow-through verification

## Implementation

**File**: `lib/executeos/outcome-contracts.ts`

**Key Functions**:
- `generateOutcomeContract()`: Generate contract for any task
- `storeOutcomeContract()`: Store contract with run
- `isOutcomeContractSatisfied()`: Check if contract is satisfied

**Integration**:
- Called in `conversation-handler.ts` for all modes
- Used by `proof-engine.ts` to generate proof summaries
- Used by `follow-through.ts` to verify completion

---

**Status**: ✅ Implemented
