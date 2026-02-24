# Proof System - Receipts and Share Pages

## Overview

Every completed responsibility ends with:
- ✅ What was done
- 🧾 Proof (links/IDs/screenshots)
- 🔜 Next steps (if any)
- ⏱ Time saved estimate
- 📤 Share button (public proof page)

## Components

### 1. Proof Bundle Storage

Stores execution proofs in `execution_proofs` table:
- Run ID
- Identity ID
- Provider (gmail, browser, etc.)
- Action (email.send, form.submit, etc.)
- Proof JSON (ID, link, screenshot, receipt, metadata)

### 2. Proof Bundle Exporter

Exports proofs as:
- **Markdown** - Human-readable format
- **JSON** - Machine-readable format
- **PDF** - Formatted receipt (future)

### 3. Public Share Pages

Public shareable proof pages at `/r/[slug]/share`:
- No authentication required
- Shows what was done
- Displays proof bundles
- Includes next steps
- Shows time saved
- Share buttons
- Referral link
- Watermark

## Usage

### Export Proof Bundle

```typescript
import { exportProofBundleAsMarkdown, exportProofBundleAsJSON } from '@/lib/executeos/proofs/exporter'

// Export as Markdown
const markdown = await exportProofBundleAsMarkdown(runId, {
  includeScreenshots: true,
  includeDomSnapshots: false,
  watermark: true,
})

// Export as JSON
const json = await exportProofBundleAsJSON(runId, {
  includeScreenshots: true,
  includeMetadata: true,
})
```

### Generate Public Share URL

```typescript
import { generatePublicShareUrl } from '@/lib/executeos/proofs/exporter'

const { url, slug } = await generatePublicShareUrl(runId, identityId)
// Returns: { url: '/r/proof-abc123/share', slug: 'proof-abc123' }
```

### Store Execution Proof

```typescript
import { storeExecutionProof, generateProofBundle } from '@/lib/executeos/proofs/bundles'

const proof = generateProofBundle('gmail', 'email.send', {
  id: 'msg-123',
  link: 'https://mail.google.com/...',
  receipt: { status: 'sent' },
})

await storeExecutionProof(identityId, 'gmail', 'email.send', proof, {
  runId: 'run-456',
})
```

## API Endpoints

### GET /api/proof/export
Export proof bundle as Markdown or JSON.

Query params:
- `runId` - Run ID (required)
- `format` - 'markdown' or 'json' (default: 'markdown')

Response: File download

### GET /r/[slug]/share
Public proof share page (no auth required).

Shows:
- What was done
- Proof bundles
- Next steps
- Time saved
- Share buttons
- CTA to try ExecuteOS

## Integration Points

- **Universal Executor**: Stores proofs after execution
- **Browser Operator**: Captures screenshots and DOM snapshots
- **Receipts Panel**: Shows proofs in UI
- **Share Card**: Generates share URLs
- **Public Gallery**: Lists public proof pages

## Security

- **Public pages** are opt-in only
- **Proof data** is sanitized (no sensitive info)
- **View tracking** for analytics
- **Share tracking** for viral metrics
- **Watermark** shows ExecuteOS branding

## Examples

### Email Proof
```json
{
  "id": "msg-abc123",
  "link": "https://mail.google.com/mail/u/0/#inbox/msg-abc123",
  "receipt": {
    "status": "sent",
    "to": "john@example.com",
    "subject": "Project Update"
  },
  "timestamp": "2026-02-05T15:30:00Z"
}
```

### Browser Proof
```json
{
  "id": "task-xyz789",
  "link": "https://example.com/form/submitted",
  "screenshot": "base64...",
  "domSnapshot": "<html>...",
  "receipt": {
    "status": "submitted",
    "formId": "contact-form"
  },
  "timestamp": "2026-02-05T15:35:00Z"
}
```
