# Proof Bundle

## Overview

Evidence-grade receipts with verifiable anchors, copy-ready packets, and exact paste instructions. Exportable as markdown for sharing.

## Verifiable Anchors

**Types**:
- `id`: Message IDs, event IDs, document IDs
- `link`: URLs to created resources
- `hash`: Content hashes for verification
- `timestamp`: Execution timestamps

**Examples**:
- Email Message ID: `msg_abc123`
- Calendar Event ID: `evt_xyz789`
- Document Link: `https://docs.google.com/...`
- Content Hash: `sha256:...`
- Execution Timestamp: `2024-01-01T12:00:00Z`

## Copy-Ready Packets

**For Assisted Execution**:
- Each step includes copy-ready content
- Exact paste instructions: "Copy step 1 and paste it into your task management system"
- Formatted for easy copying (code blocks)

**Example**:
```markdown
**Step 1:**
```
Review the document
```
*Copy step 1 and paste it into your task management system*
```

## Exact Paste Instructions

**For Delegated Execution**:
- Format-specific paste locations
- Webhook: "Paste here: Webhook URL field in your integration settings"
- Zapier: "Paste here: Zapier action configuration → Data field"
- API Spec: "Paste here: API documentation or Postman collection"
- Script: "Paste here: Terminal or script file"

## Proof Bundle Export

**Function**: `generateProofBundle()`

**Format**: Markdown

**Sections**:
1. **Outcome**: What was accomplished
2. **Acceptance Criteria**: Checklist format
3. **Proof**: List of proof items
4. **Verifiable Anchors**: IDs, links, hashes, timestamps
5. **Action Packets**: Step-by-step guides with copy-ready items
6. **Payloads**: Structured data with exact paste locations
7. **Next Actions**: 1-3 next steps

**Usage**:
```typescript
const bundle = generateProofBundle(receipt, proofSummary, outcomeContract)
// User can download/share this markdown file
```

## Integration

**File**: `lib/executeos/proof-engine.ts`

**Updated Receipts**:
- Native: Includes verifiable anchors from execution events
- Assisted: Includes copy-ready packets with paste instructions
- Delegated: Includes exact paste locations per format
- Cognitive: Includes timestamp anchors

---

**Status**: ✅ Implemented
