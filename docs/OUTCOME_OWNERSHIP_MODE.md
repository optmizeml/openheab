# Outcome Ownership Mode (OOM)

**Primary user-facing experience for ExecutionOS.**

---

## WHAT USERS SEE

Users see a list of **"Owned Outcomes"** — not tasks, not workflows.

Each outcome represents a **permanent responsibility** ExecutionOS maintains over time.

### Statuses

- **Owned** - ExecutionOS actively maintains this outcome
- **Watching** - Monitoring for changes, pending verification
- **Degraded** - Issues detected, requires attention
- **Broken** - Protocol integrity compromised, system halted

---

## HOW IT MAPS TO PROTOCOL TRUTH

OOM aggregates from multiple protocol layers:

### Data Sources

1. **Guarantees** - Standing promises continuously upheld
2. **Commitments** - Expected future occurrences
3. **Operation Items** - Operational responsibilities
4. **Authoritative States** - Verified operational truth
5. **Settlement Records** - Multi-party agreements
6. **Derived States** - External system mirrors
7. **Protocol Integrity Reports** - Guardian status

### Status Derivation Rules

#### Owned Status
Requires **one of**:
- Irreversible settlement exists for the subject, OR
- 3+ confirmed execution events with confidence >= 0.8

**AND**:
- No overdue commitments
- No unresolved operation items
- Guarantee status is active (not degraded/broken)
- No contradictions in last 30 days

#### Watching Status
When:
- Guarantee status is 'watching'
- Commitment status is 'due_soon'
- Soft/firm finality (not irreversible)
- Pending verification
- Upcoming expectation window

#### Degraded Status
When **any**:
- Guarantee status is 'degraded'
- Commitment is overdue or violated
- Operation item is unresolved
- Conflict detected
- Divergence detected
- Verification uncertain (<2 verification classes)
- Settlement pending

#### Broken Status
When **any**:
- Protocol guardian mode is 'halted' or 'frozen'
- Guarantee status is 'broken'
- Repeated contradictions detected

---

## WHY IT IS NOT A TASK LIST

### Task Language (FORBIDDEN)
- ❌ "Run", "Execute", "Complete"
- ❌ "Job", "Task", "Workflow"
- ❌ "Pending", "In Progress", "Done"

### Outcome Language (REQUIRED)
- ✅ "Owned", "Maintained", "Watching"
- ✅ "Outcome", "Responsibility", "Guarantee"
- ✅ "Degraded", "Broken", "Restored"

**Reason:** ExecutionOS describes what is true, not what to do. Outcomes are maintained states, not executed tasks.

---

## PROOF VERIFICATION

Every outcome that claims "owned" status must link to canonical proof.

### Proof Requirements

1. **Execution Event ID** - Links to `/api/verify/event/{execution_event_id}`
2. **Evidence Ledger** - Verifiable via evidence ledger chain
3. **Settlement Record** - Multi-party agreement proof

### Verification Endpoints

- **Public Verification:** `GET /api/verify/event/{execution_event_id}`
- **Evidence Ledger:** `GET /api/evidence/ledger/{record_id}`
- **Settlement Proof:** `GET /api/settlement/{settlement_id}/proof`

### Proof Display Rules

- ✅ Show proof link **only** when `execution_event_id` exists
- ✅ Link must point to public verification endpoint
- ✅ Display "Canonical: yes" **only** when `canonical=true`
- ✅ Display "Reliance: must_rely" when `reliance=must_rely`

---

## PROTOCOL COMPLIANCE

### External Interfaces

**CRITICAL:** External integrators **MUST NOT** use `/api/org/[id]/outcomes`.

External integrators use:
- `GET /api/state/subscribe` - SSE stream of OperationalState
- `GET /api/state/:subjectType/:subjectFingerprint` - Query specific state
- `GET /api/state/replay` - Deterministic replay

### Internal UI Route

`/api/org/[id]/outcomes` is **internal UI only**:
- Aggregates protocol truth for display
- Not part of external API contract
- Headers indicate: `X-ExecutionOS-Route-Type: internal-ui`

### Response Format

Internal UI route returns JSON array of `OutcomeOwnership` objects.

**This is allowed** because:
- It's internal UI aggregation
- Not exposed to external integrators
- Backed by OperationalState protocol truth
- No decision semantics

---

## ARCHITECTURE

### Data Flow

```
Protocol Layers (OperationalState)
    ↓
computeOwnedOutcomes() (aggregation)
    ↓
OutcomeOwnership[] (UI model)
    ↓
UI Components (display)
```

### Key Functions

- `computeOwnedOutcomes(orgId)` - Main aggregation function
- `computeOutcomeFromGuarantee()` - Maps guarantee to outcome
- `computeOutcomeFromCommitment()` - Maps commitment to outcome
- `computeOutcomeFromOperationItem()` - Maps operation item to outcome

---

## CONSTRAINTS

### Non-Negotiable Rules

1. ✅ **No decision responses** - Outcomes describe truth, not permissions
2. ✅ **Outcome language only** - No task/workflow terminology
3. ✅ **Proof required** - Owned status requires verifiable proof
4. ✅ **Evidence-based** - Status derived from protocol truth
5. ✅ **Privacy-safe** - Degraded reason codes are generic

### Protocol Linkage

- Outcomes must match actual `execution_events` entries
- Proof links must point to verifiable endpoints
- Status cannot be "owned" without evidence
- Contradictions force degraded status

---

## USAGE

### For Users

1. Navigate to `/org/{orgId}/outcomes`
2. View owned outcomes by status
3. Click proof links to verify canonical events
4. Monitor degraded/broken outcomes

### For Developers

1. Use `computeOwnedOutcomes()` to get outcomes
2. Display via `<OwnedOutcomes>` component
3. Link proofs to verification endpoints
4. Never expose decision semantics

---

## TESTING

See `tests/oom/outcome-ownership.test.ts` for:
- Status computation rules
- Proof linkage requirements
- Protocol compliance
- Category mapping

---

## OUTCOME OWNERSHIP RECEIPTS (OOR)

**Making "Owned" outcomes emotionally meaningful while remaining protocol-truthful.**

### What Receipts Mean

Receipts provide **protocol-truthful proof** that an outcome can be trusted without re-checking.

**Receipt Levels:**

1. **VERIFIED** - Outcome is verified with canonical proof
2. **MUST-RELY** - Never check again (Reliance Mandate)
3. **INSURED** - Never check again (Insured)

### Eligibility Rules

Receipt eligibility is derived **only** from protocol fields:

#### VERIFIED
- `finality` in {firm, irreversible}
- `execution_event_id` exists
- `canonical` = true

#### MUST-RELY
- All VERIFIED requirements, PLUS:
- `finality` = irreversible
- `reliance` = must_rely
- `reliance_window_expires_at` exists
- `canonical` = true

#### INSURED
- All MUST-RELY requirements, PLUS:
- Liability coverage exists OR
- Covered execution exists for the subject/event

### Why It's Truthful

Receipts are **not promises** - they are **protocol-derived facts**:

- ✅ Based on actual execution events
- ✅ Verified via evidence ledger
- ✅ Linked to liability coverages
- ✅ Downgraded when guardian mode is unsafe

**No hype. No marketing. Only protocol truth.**

### Guardian Mode Restrictions

When guardian mode is degraded/unsafe/halted:
- Maximum receipt level = **VERIFIED**
- MUST-RELY and INSURED are **never shown**
- "Never check again" message is **suppressed**

This ensures receipts remain truthful even during protocol integrity issues.

### Proof Verification

Every receipt links to verifiable proof:

1. **Receipt URI** → `/api/verify/event/{execution_event_id}`
2. **Proof Bundle Hash** → Evidence ledger entry
3. **Reliance Window** → Expiration timestamp

**Users can verify receipts independently** via public endpoints.

### Link to Verify Endpoint

Receipt badges link to: `/api/verify/event/{execution_event_id}`

This endpoint provides:
- Event existence verification
- Finality confirmation
- Chain integrity proof
- Signature validation

### Evidence Ledger Concept

The evidence ledger is an **append-only, hash-chained** record of all protocol events.

Each receipt references a ledger entry via `proof_bundle_hash`, enabling:
- Independent verification
- Audit trail reconstruction
- Chain integrity validation

See `docs/RRL_EVIDENCE_LEDGER.md` for complete documentation.

---

## RECEIPT ARTIFACT

**Portable, privacy-safe proof artifacts for owned outcomes.**

### What It Is

A **Receipt Artifact** is a deterministic, privacy-safe JSON document that serves as portable proof for an owned outcome. Users can copy the receipt and share verification links.

### What It Contains

Receipt artifacts include:

- **Protocol Fields**: receipt_level, canonical, finality, assumed, reliance_level
- **Subject Reference**: subject type and fingerprint
- **Execution Reference**: execution_event_id (required for verified/must_rely/insured)
- **Proof Bundle Hash**: Evidence ledger record hash for verification
- **Liability Status**: Coverage status (covered/not_covered/bypassed/unknown)
- **Verification Links**: Links to public verification endpoints
- **Expiration**: Reliance window expiry (for must_rely/insured)

### Privacy Guarantee

**Receipt artifacts contain NO PII:**

- ❌ No emails
- ❌ No amounts or currency values
- ❌ No invoice/order numbers
- ❌ No credit card patterns
- ❌ No SSN patterns
- ❌ No long digit sequences (8+)
- ❌ No merchant names or identifiers

All artifacts are validated before generation. If PII is detected, generation fails with a privacy violation error.

### How to Use

#### Copy Receipt

1. Click **"Copy Receipt"** button on any outcome with receipt_level verified/must_rely/insured
2. Receipt JSON is copied to clipboard
3. Paste into Jira/Xero/Okta notes as immutable proof reference

#### Share Verification Link

1. Click **"Share Verification Link"** button
2. Public verification URL is copied to clipboard
3. Share with stakeholders for independent verification

### Optional Signing

Receipts can be optionally signed with HMAC-SHA256:

- **Secret**: `RECEIPT_SIGNING_SECRET` or `EXECUTIONOS_LEDGER_SIGNING_SECRET` (env)
- **Algorithm**: HS256
- **Payload**: `canonical_json|timestamp|nonce`
- **Replay Protection**: Timestamp + nonce prevent replay attacks

If signing secret is not configured, receipts are generated without signature (sig: null).

### Offline Verification

Receipts can be verified offline:

1. **Canonical JSON**: Deterministic key ordering ensures same artifact → same hash
2. **Artifact Hash**: SHA256 hash of canonical JSON
3. **Signature Verification**: If signed, verify HMAC-SHA256 signature
4. **Public Verification**: Use `verify_event_url` to verify execution event independently

### Receipt Levels

- **verified**: Firm/irreversible finality + canonical + execution_event_id
- **must_rely**: Irreversible + must_rely + reliance window + canonical
- **insured**: must_rely + liability coverage

### Guardian Mode Restrictions

When guardian mode is degraded/unsafe/halted:
- Receipt level is capped at **verified** (never must_rely/insured)
- "Never check again" message is suppressed
- Receipt artifact reflects effective receipt level

### API Endpoint

**GET** `/api/org/{orgId}/outcomes/{outcomeKey}/receipt`

- **Format**: `?format=json` (default) or `?format=text`
- **Auth**: Required (org membership)
- **Response**: Receipt payload (artifact + hash + optional sig)

**Example:**

```bash
curl -H "Authorization: Bearer {token}" \
  "https://api.example.com/api/org/org-123/outcomes/guarantee:test-1/receipt?format=text"
```

### Integration with External Systems

Receipts can be attached to external systems (Jira, Xero, Okta) as immutable proof pointers:

1. Copy receipt JSON
2. Paste into system notes/comments
3. Include verification link for stakeholders
4. Receipt serves as permanent proof reference

See `docs/ADOPTION_PACK.md` for integration examples.

---

## PORTABLE RECEIPT

**Copy/share flows that users actually use.**

### Receipt Modal

The receipt modal (`components/oom/receipt-modal.tsx`) provides a complete interface for viewing, copying, and downloading receipt artifacts:

- **Tabs**: JSON / Text formats
- **Copy Actions**: Copy JSON, Copy Text, Copy Verification Link
- **Download**: Download receipt.json file
- **Privacy Badge**: Clear indication that receipts are privacy-safe
- **Microcopy**: Context-aware messaging based on receipt level

### Copy/Share UX

#### For Insured/Must-Rely Outcomes

**Microcopy:**
- "Portable receipt. Paste into the counterparty ticket. No follow-up needed."
- Only shown when guardian mode is normal

**Actions:**
1. Click "View Receipt" button
2. Modal opens with JSON/Text tabs
3. Copy JSON or Text format
4. Paste into Jira/Zendesk/Slack ticket
5. Counterparty can verify via `/api/verify/receipt`

#### For Verified Outcomes

**Microcopy:**
- "Portable receipt. Counterparty can verify independently."

**Actions:**
1. Copy receipt (JSON or Text)
2. Share verification link
3. Counterparty verifies independently

#### Guardian Halted Mode

**Microcopy:**
- "System in restricted mode; receipt is informational."
- "Never check again" messaging is suppressed

### Receipt Formats

#### JSON Format

Full `ReceiptEnvelope` with:
- Canonical artifact
- Artifact hash
- Optional signature
- Issued timestamp

**Use case:** Programmatic verification, storage, offline verification

#### Plain Text Format

Factual, minimal receipt:
```
Execution reference: evt_xyz789
Receipt level: insured
Verify: /verify/event/evt_xyz789
State: owned (irreversible)
```

**Use case:** Pasting into tickets, emails, notes

### Public Verification

**POST /api/verify/receipt**

Counterparties can verify receipt authenticity without signup:

1. Extract `artifact_canonical` and `artifact_hash` from receipt
2. Optionally include `signature` if present
3. POST to `/api/verify/receipt`
4. Receive validation result:
   - `hash_valid`: Artifact hash matches canonical JSON
   - `signature_valid`: Signature is valid (if present)
   - `valid`: Overall validity

**No authentication required. No org lookup. Pure proof verification.**

### Integration with Proof Propagation Engine

When proof propagation publishes to external systems, it can optionally include receipt hash:

**In PPE payload:**
```json
{
  "execution_event_id": "evt_xyz789",
  "verify_url": "/verify/event/evt_xyz789",
  "receipt_hash": "abc123def456..."
}
```

**Adapter output:**
```
Execution reference: evt_xyz789
Verify: /verify/event/evt_xyz789
Receipt hash: abc123def456...
```

This allows external systems to reference receipt artifacts without storing full JSON.

### Best Practices

1. **Use plain text** for easy pasting into tickets
2. **Include verification link** for independent verification
3. **Never include PII** - receipts are validated before generation
4. **Respect guardian mode** - downgrade messaging when restricted
5. **Verify signatures** when present, but don't require them

See `docs/RECEIPT_OBJECT_STANDARD.md` for complete technical specification.

---

**Outcome Ownership Mode: Permanent responsibility backed by protocol truth.**

**Receipts: Protocol-truthful proof you never need to check again.**

**Receipt Artifacts: Portable, privacy-safe proof references.**

**Portable Receipt: Copy/share flows that users actually use.**
