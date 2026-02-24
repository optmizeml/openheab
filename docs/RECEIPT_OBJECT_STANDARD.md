# Receipt Object Standard

## Overview

The Receipt Object Standard defines a portable, privacy-safe proof artifact for ExecutionOS outcomes. Receipts can be copied, shared, attached to external systems, and verified offline without exposing sensitive information.

## Architecture

### ReceiptEnvelope

The receipt envelope wraps a canonical artifact with hash and optional signature:

```typescript
interface ReceiptEnvelope {
  artifact: ReceiptArtifactCanonical  // Deterministic canonical structure
  artifact_hash: string                // SHA256 hash of canonical JSON
  signature?: {                        // Optional HMAC-SHA256 signature
    alg: 'HS256'
    sig: string
    nonce: string
    ts: string
  } | null
  issued_at: string                    // ISO8601 - volatile, not in canonical
}
```

### ReceiptArtifactCanonical

The canonical artifact excludes volatile timestamps (`issued_at` is in the envelope only):

```typescript
interface ReceiptArtifactCanonical {
  version: 'oor/1'
  outcome_key: string
  receipt_level: 'none' | 'verified' | 'must_rely' | 'insured'
  subject: {
    type: string
    fingerprint: string
  }
  state: {
    value: string
    finality: 'soft' | 'firm' | 'irreversible'
    canonical: boolean
    assumed: boolean
    reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
    authority_stage: 'advisory' | 'blocking' | 'native'
    effective_at: string  // ISO8601
  }
  proof: {
    execution_event_id?: string
    verify_url?: string
    ledger_bundle_hash?: string | null
    chain_proof?: Record<string, unknown> | null
  }
  coverage?: {
    covered: boolean
    policy_version?: string | null
  }
  reliance_window?: {
    expires_at?: string | null
  }
  guardian: {
    mode: 'normal' | 'degraded' | 'unsafe' | 'halted'
    restricted: boolean
  }
}
```

## Determinism & Hashing

### Canonical JSON

All receipt artifacts are serialized using **canonical JSON** with stable key ordering:

- Object keys are sorted alphabetically (recursively)
- Arrays preserve order
- `null` and `undefined` are both represented as `"null"`
- No whitespace between keys/values

### Hash Computation

The artifact hash is computed as:

```
artifact_hash = SHA256(canonicalizeJson(ReceiptArtifactCanonical))
```

**Important**: `issued_at` is NOT included in the canonical artifact, ensuring the hash is stable across multiple requests for the same outcome state.

## Signing

### Optional Signing

Receipt signing is **optional** and gracefully degrades if `RECEIPT_SIGNING_SECRET` is not configured.

### Signature Format

If signing is enabled:

```typescript
signature = HMAC-SHA256(
  secret: RECEIPT_SIGNING_SECRET,
  payload: `${artifact_hash}:${timestamp}:${nonce}`
)
```

The signature includes:
- `alg`: Always `'HS256'`
- `sig`: Hex-encoded HMAC signature
- `nonce`: Random 16-character hex string
- `ts`: ISO8601 timestamp

### Replay Protection

Signatures include a timestamp and nonce to prevent replay attacks. The verification endpoint validates signatures but does not enforce strict time windows (signatures are for authenticity, not authorization).

## Privacy Constraints

### PII Validation

Receipt artifacts MUST pass strict PII validation:

**Forbidden patterns:**
- Email addresses (`user@example.com`)
- Credit card numbers (`1234-5678-9012-3456`)
- SSN patterns (`123-45-6789`)
- Dollar amounts (`$1000.00`)
- Invoice/order numbers (`Invoice #12345`)
- Long digit sequences (8+ digits)

**Forbidden keys:**
- `merchant`, `email`, `user`, `customer`, `client`, `invoice`, `order`, `account`
- Keys containing `amount` with non-null values

### Coverage Amounts

**Never include coverage amounts** in receipts. The `coverage` object only includes:
- `covered`: boolean
- `policy_version`: string | null (only if it doesn't leak PII)

## Verification Endpoint

### POST /api/verify/receipt

Public endpoint for verifying receipt artifacts:

**Request:**
```json
{
  "artifact_canonical": ReceiptArtifactCanonical,
  "artifact_hash": string,
  "signature": {
    "alg": "HS256",
    "sig": string,
    "nonce": string,
    "ts": string
  }
}
```

**Response:**
```json
{
  "valid": boolean,
  "hash_valid": boolean,
  "signature_valid": boolean | null,
  "reason": string | undefined
}
```

**Usage:**
1. Counterparty receives receipt artifact
2. Extracts `artifact_canonical` and `artifact_hash`
3. Optionally includes `signature` if present
4. POSTs to `/api/verify/receipt`
5. Receives validation result

No authentication required. No org lookup. Pure proof verification.

## Integration with Proof Propagation Engine

### Optional Receipt Hash

When proof propagation publishes to external systems (Jira, Zendesk, Slack), it can optionally include the receipt artifact hash:

```typescript
// In PPE payload
{
  execution_event_id: "...",
  verify_url: "/verify/event/...",
  receipt_hash: "abc123..."  // Optional
}
```

### Rule Configuration

Publication rules can include `include_receipt_hash: boolean` to enable receipt hash inclusion in publications.

**Example adapter output:**
```
Execution reference: evt_xyz789
Verify: /verify/event/evt_xyz789
Receipt hash: abc123def456...
```

## Usage Examples

### Copy Receipt (JSON)

```typescript
const response = await fetch(`/api/org/${orgId}/outcomes/${outcomeKey}/receipt`)
const envelope: ReceiptEnvelope = await response.json()
await navigator.clipboard.writeText(JSON.stringify(envelope, null, 2))
```

### Copy Receipt (Plain Text)

```typescript
const response = await fetch(`/api/org/${orgId}/outcomes/${outcomeKey}/receipt?format=text`)
const text = await response.text()
await navigator.clipboard.writeText(text)
```

### Paste into Jira/Zendesk/Slack

1. Open receipt modal
2. Copy plain text receipt
3. Paste into ticket/thread notes
4. Counterparty can verify via `/api/verify/receipt`

### Offline Verification

1. Download receipt JSON (`receipt.json`)
2. Extract `artifact_canonical` and `artifact_hash`
3. Compute hash: `SHA256(canonicalizeJson(artifact_canonical))`
4. Compare with `artifact_hash`
5. Optionally verify signature if present

## API Endpoints

### GET /api/org/[id]/outcomes/[outcomeKey]/receipt

**Internal UI route** (auth required, org membership required)

**Query params:**
- `format`: `'json'` (default) | `'text'`

**Response:**
- JSON: `ReceiptEnvelope`
- Text: Plain text receipt (factual, no marketing)

**Headers:**
- `X-ExecutionOS-Internal: true`
- `X-ExecutionOS-Guardian-Mode: normal|degraded|unsafe|halted`
- `Cache-Control: private, max-age=60`

### GET /api/org/[id]/outcomes/[outcomeKey]/receipt/signed

**Internal UI route** (auth required)

Returns receipt envelope with signature status:
- `signing_status`: `'signed'` | `'signing_failed'` | `'disabled'`
- `signing_reason`: Explanation if disabled

### POST /api/verify/receipt

**Public endpoint** (no auth required)

Validates receipt artifact hash and optional signature.

## Guardian Mode Restrictions

If guardian mode is `degraded`, `unsafe`, or `halted`:

- Receipt level is capped (never shows `insured`/`must_rely` if guardian restricts)
- UI suppresses "Never check again" messaging
- Receipt artifact reflects effective guardian mode

## Best Practices

1. **Always validate PII** before generating receipts
2. **Use canonical JSON** for deterministic hashing
3. **Include receipt hash** in PPE publications when appropriate
4. **Never store receipts** with PII; validate before generation
5. **Use plain text format** for easy pasting into external systems
6. **Verify signatures** when present, but don't require them

## See Also

- [Outcome Ownership Mode](./OUTCOME_OWNERSHIP_MODE.md)
- [Proof Propagation Engine](./PROOF_PROPAGATION_ENGINE.md)
- [Protocol Lint](./PROTOCOL_LINT.md)
