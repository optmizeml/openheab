# APN Closure Block — APN v1.1

## Purpose

The Closure Block is a deterministic, privacy-safe, neutral proof closure format that combines:
1. **Statement** — What is true (from operational proof renderer)
2. **Action Indicator** — What the counterparty should do
3. **Portable Proof References** — execution_event_id, verify URL, receipt_hash (if available)
4. **APN Nudge** — Optional APN line (if eligible)

## Non-Negotiable Guarantees

### No Truth Modification
- Closure block does NOT modify OperationalState, settlement finality, assumptions, or reliance levels
- It is presentation-only, derived from existing protocol events

### Privacy Guarantee
- **Never includes**: emails, names, invoice numbers, amounts, currency symbols, card patterns, SSNs, phone numbers, addresses
- **Only includes**: window days, "finalized outcomes", "follow-up verification work", bounded integer counts, execution_event_id, verify URL, receipt_hash (hash only, never full receipt JSON)

### Non-Marketing Guarantee
- Banned words: "ExecutionOS", "platform", "product", "integrate", "integration", "dashboard", "feature", "pricing", "trial", "demo", "sign up", "signup", "book", "call", "sales", "customer", "upgrade"
- Language is neutral and operational, not persuasive

### Idempotency Preservation
- Closure block is included in publication payload but **NOT** in idempotency key generation
- Idempotency key is based on: organizationId, systemName, targetType, targetFingerprint, executionEventId, publicationType, templateKey
- Changes to closure block eligibility do not create duplicate publications

## Format

```
CLOSURE
{statement}
What you should do: {actionIndicator}
Reference: Event {executionEventId}
Verify: {verifyUrl}
Receipt hash: {receiptHash}   (only if present)
Independent re-verification is unnecessary during the reliance window.   (only if must_rely)
{apnLine}                     (only if present)
```

### Rules
- Max 7 lines
- Max 500 characters
- Plain text only (no emoji, bold, markdown)
- Single sentence per line (except statement)
- Stable whitespace normalization

## Eligibility

Closure block is computed and included when **ALL** conditions are met:
1. Event is `canonical=true`
2. Finality is `firm` or `irreversible` (never `soft` or `conflict`)
3. Guardian mode is `normal` (not `degraded`, `unsafe`, or `halted`)
4. Event is not a conflict

## Where It Appears

### External Publications (Jira/Zendesk/Slack)
- When closure block is present, adapters publish **ONLY** the closure block (replaces legacy rendered body + receipt hash + APN line)
- Verify URL is included inside closure block, so adapters do not duplicate it
- If closure block is absent, adapters fall back to legacy format

### Verification Page
- "Copy Closure Block" button appears when:
  - Event is canonical + firm/irreversible
  - Not a conflict
  - Guardian mode is not halted
  - Closure block was successfully computed
- Button copies the same closure block format used in external publications

## Privacy Validation

Multi-layer validation:
1. **Banned words check** — Rejects any banned marketing words
2. **PII pattern detection** — Regex patterns for emails, credit cards, SSNs, currency, invoice numbers, long digit sequences
3. **Receipt artifact validator** — Reuses `validateReceiptArtifactNoPII` for additional checks
4. **Length and line count** — Enforces max 500 chars and max 7 lines

## Suppression Rules

Closure block is suppressed (not computed) when:
- Guardian mode is not `normal`
- Event is not canonical
- Finality is `soft` or `conflict`
- Event is a conflict type

If closure block computation fails (validation error, etc.), publication still succeeds (best-effort).

## Implementation Details

### Files
- `lib/proof-propagation/render-closure-block.ts` — Renderer and sanitizer
- `lib/proof-propagation/engine.ts` — PPE integration (computes closure block)
- `lib/proof-propagation/adapters/registry.ts` — Adapter updates (Jira/Zendesk/Slack)
- `app/verify/event/[executionEventId]/page.tsx` — Verification page integration
- `app/verify/event/[executionEventId]/copy-closure-block-button.tsx` — Copy button component

### Receipt Hash
- Receipt hash is obtained from `evidence_ledger.record_hash` if available
- Only the hash is included, never the full receipt JSON
- Receipt hash is optional (closure block is valid without it)

### Verify URL
- Must be absolute URL (includes base domain)
- Derived from `NEXT_PUBLIC_APP_URL` or `VERCEL_URL` environment variables
- Falls back to `https://app.executeos.com` if env vars not set

## Testing

See:
- `tests/proof-propagation/closure-block.test.ts` — Renderer and sanitizer tests
- `tests/proof-propagation/adapters-closure.test.ts` — Adapter integration tests
- `tests/verify/closure-copy.test.tsx` — Verification page copy button tests

## Compliance

- ✅ No truth modification
- ✅ Privacy-safe (no PII)
- ✅ Non-marketing (banned words enforced)
- ✅ Idempotency preserved
- ✅ Deterministic output
- ✅ Guardian-aware suppression
- ✅ Best-effort (does not fail publications)
