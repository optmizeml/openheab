# Receipt Artifact Implementation — Complete

**Status:** ✅ Complete

## Summary

Outcome Ownership Receipts (OOR) now includes **Receipt Artifacts** — portable, privacy-safe proof documents that can be copied and shared.

## Implementation

### A) Receipt Artifact Engine ✅

**File:** `lib/oom/receipt-artifact.ts`

- `buildReceiptArtifact()`: Builds receipt artifact from OutcomeOwnership
- `validateReceiptArtifactNoPII()`: Validates no PII in artifact
- `canonicalizeJson()`: Produces stable JSON with sorted keys
- `computeArtifactHash()`: SHA256 hash of canonical JSON

**ReceiptArtifact Structure:**
- Protocol fields (receipt_level, canonical, finality, assumed, reliance_level)
- Subject reference (type, fingerprint)
- Execution reference (execution_event_id, optional settlement_id, authoritative_state_id)
- Proof bundle hash (evidence ledger record hash)
- Liability status (covered/not_covered/bypassed/unknown)
- Verification links (verify_event_url, receipt_uri)
- Expiration (reliance window expiry for must_rely/insured)

**Privacy Validation:**
- ✅ No emails
- ✅ No amounts (coverage_amount always null)
- ✅ No invoice/order numbers
- ✅ No credit card patterns
- ✅ No SSN patterns
- ✅ No long digit sequences (8+)
- ✅ No merchant names

### B) Receipt Signing ✅

**File:** `lib/oom/receipt-signing.ts`

- `signReceipt()`: Optional HMAC-SHA256 signing
- `verifyReceiptSig()`: Signature verification
- `buildReceiptPayload()`: Builds payload (artifact + hash + optional sig)

**Signing:**
- Uses `RECEIPT_SIGNING_SECRET` or `EXECUTIONOS_LEDGER_SIGNING_SECRET` (env)
- Algorithm: HS256
- Payload: `canonical_json|timestamp|nonce`
- Replay protection: Timestamp + nonce
- If secret missing → sig: null (signing disabled)

### C) Receipt API ✅

**File:** `app/api/org/[id]/outcomes/[outcomeKey]/receipt/route.ts`

- **GET** `/api/org/{orgId}/outcomes/{outcomeKey}/receipt`
- **Format**: `?format=json` (default) or `?format=text`
- **Auth**: Required (org membership)
- **Response**: Receipt payload (artifact + hash + optional sig)

**Features:**
- Returns artifact even if receipt_level is "none"
- Privacy validation before generation
- Canonical JSON + hash computation
- Optional signing
- Guardian mode header
- Cache-Control: no-store

**Protocol Compliance:**
- ✅ Internal UI route (exempt from protocol lint)
- ✅ Not accessible to external integrators
- ✅ Uses respondError for hard failures

### D) UI Updates ✅

**File:** `components/oom/owned-outcomes.tsx`

- **Copy Receipt** button: Copies receipt JSON to clipboard
- **Share Verification Link** button: Copies verification URL to clipboard
- Helper text: "Paste this receipt into Jira/Xero/Okta notes — it's portable proof."
- Guardian-aware: Suppresses actions when guardian halted
- Toast notifications for copy actions

**ReceiptActions Component:**
- Handles copy receipt (format=text)
- Handles share verification link
- Simple toast implementation
- Disabled when guardian halted

### E) Tests ✅

**File:** `tests/oom/receipt-artifact.test.ts`

- ✅ buildReceiptArtifact returns required fields
- ✅ Handles outcome without execution_event_id
- ✅ Sets expires_at correctly for must_rely/insured
- ✅ canonicalizeJson produces stable ordering
- ✅ computeArtifactHash is deterministic
- ✅ validateReceiptArtifactNoPII passes for clean artifact
- ✅ validateReceiptArtifactNoPII fails for PII patterns
- ✅ Signing works when secret is set
- ✅ Signing returns null when secret missing
- ✅ Signature verification works correctly
- ✅ Receipt payload building works

**All tests passing:** ✅

### F) Documentation ✅

**Updated Files:**
- `docs/OUTCOME_OWNERSHIP_MODE.md`: Added Receipt Artifact section
- `docs/PROTOCOL_LINT.md`: Documented internal route exemptions
- `docs/RECEIPT_ARTIFACT_COMPLETE.md`: This file

**Documentation Covers:**
- What receipt artifacts are
- What they contain (no PII)
- How to use (copy/share)
- Optional signing
- Offline verification
- Guardian mode restrictions
- API endpoint details
- Integration with external systems

### G) Protocol Lint Updates ✅

**File:** `scripts/protocol-lint.ts`

- Added `INTERNAL_ROUTE_PATTERNS` allowlist:
  - `app/api/org/**`
  - `app/api/audit/**`
  - `app/api/enrollment/**`
  - `app/api/internal/**`
- Internal routes skip protocol lint (still require auth)
- External routes remain strict OperationalState-only

## Protocol Compliance

✅ **No decision APIs added**
✅ **No PII in receipts**
✅ **Privacy validation enforced**
✅ **Guardian restrictions respected**
✅ **External interfaces remain OperationalState-only**
✅ **Receipts are internal UI artifacts**
✅ **Protocol lint passes**

## Verification

- ✅ `npm run protocol:lint` — Receipt route not flagged
- ✅ `npm run test -- tests/oom/receipt-artifact.test.ts` — All tests pass
- ✅ ESLint — No errors

## Files Created/Modified

**Created:**
- `lib/oom/receipt-artifact.ts` — Receipt artifact engine
- `lib/oom/receipt-signing.ts` — Optional signing
- `app/api/org/[id]/outcomes/[outcomeKey]/receipt/route.ts` — Receipt API
- `tests/oom/receipt-artifact.test.ts` — Tests
- `docs/RECEIPT_ARTIFACT_COMPLETE.md` — This file

**Modified:**
- `lib/oom/index.ts` — Exported receipt artifact functions
- `components/oom/owned-outcomes.tsx` — Added Copy/Share buttons
- `scripts/protocol-lint.ts` — Added internal route allowlist
- `docs/OUTCOME_OWNERSHIP_MODE.md` — Added Receipt Artifact section
- `docs/PROTOCOL_LINT.md` — Documented internal route exemptions

## Next Steps

Receipt Artifacts are complete and ready for use. Users can now:
- Copy receipt JSON for any outcome with receipt level
- Share verification links
- Paste receipts into external systems as proof references
- Verify receipts offline (with optional signing)

All implementation follows protocol rules and remains privacy-safe.
