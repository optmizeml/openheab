# ORIGINATION CONTROL LAYER

**ExecutionOS becomes the mandatory origin of shared operational facts.**

Systems may store state. Only ExecutionOS may originate shared state.

---

## Overview

The Origination Control Layer establishes ExecutionOS as the **mandatory origin** for any multi-party operational action. This transforms ExecutionOS from a verification service into the **handshake required for operational agreement**.

**Key Principle:** Removing ExecutionOS does not break automation. It breaks agreement. Systems continue functioning internally, but cannot safely coordinate with others.

---

## SECTION 1 — Event Origination Requirement

Any multi-party operational action **must** reference an `execution_event_id`.

**Required for:**
- Payment confirmation
- Cancellation acceptance
- Refund completion
- Access grant/revoke
- Compliance fulfillment

**Enforcement:**
- If an external system performs an action without a valid `execution_event_id`, the state is considered **non-canonical**.
- Non-canonical actions are recorded in `non_canonical_actions` table.
- External systems must validate origination before propagating downstream effects.

**API Endpoint:**
```
POST /api/origination/validate
{
  "organization_id": "...",
  "external_system": "...",
  "action_type": "payment" | "cancellation" | "refund" | "access_grant" | "access_revoke" | "compliance",
  "subject_type": "...",
  "subject_fingerprint": "...",
  "execution_event_id": "...", // Optional - required for multi-party actions
  "local_record_id": "..."
}

Response:
{
  "valid": true | false,
  "canonical": true | false,
  "reason": "...",
  "canonical_header": "true" | "false"
}
```

---

## SECTION 2 — Shared Reality Rule

A state is considered **"shared truth"** only if:

1. `execution_event_id` exists
2. Event verifies via public endpoint (`/api/verify/event/{execution_event_id}`)
3. Event has settlement finality ≥ `firm`

**Otherwise:** The state is **unilateral**, not bilateral.

**Implications:**
- Systems must treat unilateral states as **provisional**.
- Only canonical states may trigger webhooks, update accounting ledgers, close disputes, satisfy SLAs.
- Non-canonical states are local-only and cannot be relied upon by other parties.

**Implementation:**
- `OperationalState.canonical` field indicates canonical status.
- `isCanonicalState()` function checks: `executionEventId exists && finalityLevel >= 'firm'`.

---

## SECTION 3 — External System Contract

External databases must store:

```typescript
external_record {
  local_id: string
  execution_event_id: string | null
  canonical: boolean // true = shared truth, false = unilateral
}
```

**Rules:**
- If `canonical = false`: System must **not propagate downstream effects**.
- Non-canonical records cannot trigger:
  - Webhooks to other systems
  - Accounting ledger updates
  - Dispute resolution
  - SLA fulfillment

**Database Schema:**
- `linked_records` table includes `canonical` column.
- `non_canonical_actions` table tracks actions performed without `execution_event_id`.
- `canonicalizeAction()` function links non-canonical actions to execution events.

---

## SECTION 4 — Canonical Enforcement

ExecutionOS introduces **Canonical Enforcement Header**:

```
X-ExecutionOS-Canonical: true | false
```

**Semantics:**
- `false` → Local-only change (unilateral)
- `true` → Globally recognized change (shared truth)

**Only canonical changes may:**
- Trigger webhooks
- Update accounting ledgers
- Close disputes
- Satisfy SLAs

**API Integration:**
- All authority endpoints (`/api/authority/pre-check`, `/api/authority/check`, `/api/authority/authorize`) include `X-ExecutionOS-Canonical` header.
- State endpoints (`/api/state/:subjectType/:subjectFingerprint`) include canonical status in response body and header.
- `OperationalState` primitive includes `canonical` field.

---

## SECTION 5 — Protocol Consequence

**Two companies cannot complete a shared workflow without:**

1. An ExecutionOS event (`execution_event_id`)
2. A verifiable proof (public verification endpoint)
3. A canonical reference (`canonical = true`)

**ExecutionOS becomes:** The handshake required for operational agreement.

**Economic Impact:**
- Systems that bypass ExecutionOS cannot coordinate safely with others.
- Non-canonical actions are recorded and escalate compliance violations.
- Network effects: Systems prefer partners with canonical state.

---

## Implementation Details

### Database Tables

**`non_canonical_actions`**
- Tracks actions performed without `execution_event_id`.
- Fields: `organization_id`, `external_system`, `action_type`, `subject_type`, `subject_fingerprint`, `local_record_id`, `performed_at`, `canonicalized_at`, `execution_event_id`.

**`linked_records` (updated)**
- Added `canonical` column (boolean, default `false`).
- Indicates whether linked record represents shared truth.

### Functions

**`validateOriginationRequirement()`**
- Validates multi-party actions have `execution_event_id`.
- Records non-canonical actions.
- Returns validation result with canonical status.

**`isCanonicalState()`**
- Checks if state is canonical: `executionEventId exists && finalityLevel >= 'firm'`.

**`canonicalizeAction()`**
- Links non-canonical action to execution event.
- Updates `linked_records.canonical = true`.

**`getCanonicalStatus()`**
- Retrieves canonical status for linked record.

### API Endpoints

**`POST /api/origination/validate`**
- Validates origination requirement for multi-party actions.
- Returns validation result and canonical status.

**Updated Endpoints:**
- `/api/authority/pre-check`: Includes `X-ExecutionOS-Canonical: false` (pre-check never canonical).
- `/api/authority/check`: Includes canonical status based on settlement finality.
- `/api/authority/authorize`: Includes canonical status based on settlement finality.
- `/api/state/:subjectType/:subjectFingerprint`: Includes `canonical` in response body and header.
- `/api/link/record`: Sets `canonical` flag based on event finality.

---

## Migration Path

1. **External systems** add `canonical` field to local records.
2. **Validate origination** before propagating downstream effects.
3. **Check canonical status** before triggering webhooks, updating ledgers, closing disputes.
4. **Link records** to execution events via `/api/link/record`.
5. **Monitor non-canonical actions** and canonicalize when execution events are created.

---

## DONE CONDITION

**Removing ExecutionOS does not break automation. It breaks agreement.**

- Systems continue functioning internally.
- Systems cannot safely coordinate with others.
- Multi-party workflows require ExecutionOS handshake.
- Non-canonical state is unilateral and provisional.

---

## Related Layers

- **Institutional Anchor Layer**: Provides `execution_event_id` and public verification.
- **Reliance Mandate Layer**: Defines when systems must rely on ExecutionOS state.
- **Standard Interface Layer**: `OperationalState` primitive includes `canonical` field.
- **Coordination Gravity Layer**: Network effects favor canonical state.
