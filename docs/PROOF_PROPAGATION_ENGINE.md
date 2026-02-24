# Proof Propagation Engine (PPE)

**Automatically posts verification links to external systems when operational outcomes become finalized.**

## Overview

The Proof Propagation Engine (PPE) makes ExecutionOS verification links appear automatically inside external systems (Jira, Zendesk, Slack, etc.) where disputes/approvals happen. This is **operational referencing**, not marketing.

**Goal:** ExecutionOS spreads through normal operations. When a settlement becomes irreversible, a Jira ticket automatically receives a comment containing the verification link + execution_event_id.

### Default behavior on irreversible settlement

- When a settlement is **irreversible** and **canonical**, the trigger points (settlement finalization, derived state, authoritative state) call `computePublicationPlan()` and `enqueuePublications()`.
- Publication intents use a **closure block** (see `docs/CLOSURE_BLOCK_STANDARD.md`): deterministic, no PII, REFERENCE format with Event, State, Finality, Canonical, Verify, Hash.
- **Idempotency**: The publication idempotency key is derived from org + system + target + execution_event_id + publication_type + template_key. It does **not** depend on APN line or benefit eligibility.
- **Guardian gating**: If Guardian mode is not normal, publication is not enqueued (suppressed).
- Zero-Touch Connectors (Jira/Zendesk/Slack) post closure blocks when **delegation intents** are processed; the delegation runner builds the block and passes it to the adapter. Connector execution is downstream of protocol truth.

## Architecture

### Components

1. **Data Model** (`proof_targets`, `proof_publications`, `proof_publication_rules`, `proof_templates`)
2. **Core Engine** (`lib/proof-propagation/engine.ts`)
3. **Adapter Registry** (`lib/proof-propagation/adapters/registry.ts`)
4. **Delivery Dispatcher** (`app/api/cron/proof-publications/route.ts`)
5. **Trigger Points** (settlement finalization, derived state creation, authoritative state canonical)

### Flow

1. **Trigger**: Settlement finalizes / derived state created / authoritative state becomes canonical
2. **Plan**: `computePublicationPlan()` matches rules and generates publication intents
3. **Enqueue**: `enqueuePublications()` creates proof_publications records and enqueues deliveries
4. **Dispatch**: Cron job processes deliveries via adapters
5. **Publish**: Adapter posts to external system (Jira comment, Zendesk note, Slack message)
6. **Record**: Publication outcome recorded (sent/failed/skipped_idempotent)

## Data Model

### proof_targets

External system targets where proofs should be published.

- `system_name`: jira, zendesk, slack, xero, okta, email, custom
- `target_type`: ticket, invoice, user, message, record
- `target_fingerprint`: External record ID (hashed/redacted)
- `config_ref`: Points to integration config/credential ref

### proof_publications

Records of publication attempts.

- `idempotency_key`: Deterministic key preventing duplicates (UNIQUE)
- `status`: planned|queued|sent|failed|skipped|skipped_idempotent
- `delivery_id`: Reference to deliveries row when enqueued (null until queued)
- `attempts`, `next_retry_at`: Retry state for failed/planned
- `detail_json`: Optional metadata (e.g. skip_reason, provider, connection_id for skipped)
- `external_receipt_id`: External system's confirmation ID

### proof_publication_rules

Rules matching operational states to publication targets.

- `match_subject_types`: JSONB array of subject types
- `match_states`: JSONB array of state values
- `min_finality`: soft|firm|irreversible
- `require_canonical`: boolean
- `require_reliance`: advisory|safe_to_rely|must_rely|null
- `publication_type`: comment|field_update|attachment|message
- `template_key`: Template to use for rendering

### proof_templates

Templates for rendering proof messages.

**Seeded Templates:**
- `reference_only`: "Execution reference: {execution_event_id}\nVerify: {verify_url}"
- `firm_notice`: "This outcome is finalized (firm). Reference: {execution_event_id}\nVerify: {verify_url}"
- `irreversible_notice`: "This outcome is irreversible. Reference: {execution_event_id}\nVerify: {verify_url}"

## Core Engine

### computePublicationPlan()

Matches operational state + execution event against rules and generates publication intents.

**Matching Logic:**
- Subject type must match `match_subject_types` (if specified)
- State must match `match_states` (if specified)
- Finality must be >= `min_finality`
- If `require_canonical`, operational state must be canonical
- If `require_reliance`, execution event reliance must be >= required level

**Output:** Array of `PublicationIntent` objects

### enqueuePublications()

Creates proof_publications records and enqueues deliveries via delivery queue.

**Idempotency:** Uses deterministic idempotency key:
```
sha256(orgId + system + target + execution_event_id + publication_type + template_key)
```

**PII Validation:** Validates payload contains no PII before enqueueing.

**Delivery Payload:**
```json
{
  "type": "executionos.proof.reference",
  "execution_event_id": "...",
  "verify_url": "/verify/event/...",
  "subject": { "type": "...", "fingerprint": "..." },
  "data": {
    "system_name": "jira",
    "target_type": "ticket",
    "publication_type": "comment",
    "rendered_body": "...",
    "finality": "firm",
    "reliance": "advisory",
    "canonical": true
  },
  "_ppe_intent": { ... }
}
```

## Adapters

### Jira Adapter

- **Supports**: ticket, issue
- **Publication Types**: comment, field_update
- **Comment**: Adds comment to issue via Jira API
- **Field Update**: Sets custom field `execution_event_id` if configured
- **Idempotency**: Checks proof_publications before publishing

**Configuration:**
- `JIRA_URL` / `JIRA_BASE_URL`
- `JIRA_API_TOKEN`
- `JIRA_EMAIL` (for Basic auth)
- `JIRA_EXECUTION_EVENT_FIELD_ID` (for field_update)

### Zendesk Adapter

- **Supports**: ticket
- **Publication Type**: comment (internal note)
- **Idempotency**: Checks proof_publications before publishing

**Configuration:**
- `ZENDESK_URL` / `ZENDESK_BASE_URL`
- `ZENDESK_EMAIL`
- `ZENDESK_API_TOKEN`

### Slack Adapter

- **Supports**: message, channel
- **Publication Type**: message
- **Idempotency**: Checks proof_publications before publishing
- **Privacy**: Must not leak sensitive details; only reference + link

**Configuration:**
- `SLACK_WEBHOOK_URL`

## Delivery Dispatcher

**Route:** `GET /api/cron/proof-publications`

**Flow:**
1. Get pending deliveries (type: `executionos.proof.reference`)
2. Extract PPE intent from payload
3. Get adapter for system
4. Get target config
5. Publish via adapter
6. Record outcome (sent/failed/skipped_idempotent)
7. Update delivery status

**Retry Logic:** Uses existing delivery queue retry/backoff semantics.

## Trigger Points

### Settlement Finalization

**Location:** `lib/iosl/settlement-engine.ts`

When settlement finalizes with `finality === 'firm' || 'irreversible'`:
1. Build operational state for both organizations
2. Get execution event
3. Compute publication plan
4. Enqueue publications

### Derived State Creation

**Location:** `lib/derived-reality/state-engine.ts`

When derived state created with `finality === 'firm' || 'irreversible'`:
1. Build operational state
2. Check canonical status
3. Get execution event
4. Compute publication plan
5. Enqueue publications

### Authoritative State Canonical

**Location:** `lib/authority/authority-service.ts`

When authoritative state becomes canonical with firm/irreversible finality and execution_event_id exists:
1. Get execution event
2. Build operational state
3. Check canonical status
4. Compute publication plan
5. Enqueue publications

## Privacy & Safety

### PII Validation

Payload must contain only:
- `execution_event_id`
- `verify_url`
- `subject_type`
- `subject_fingerprint` (hashed/redacted if needed)
- `finality`
- `reliance`
- `canonical`

**Forbidden:**
- Merchant names
- Amounts
- Invoice numbers
- Emails
- Credit card patterns
- SSN patterns
- Long digit sequences (8+)

Uses `validateReceiptArtifactNoPII()` from receipt artifact validation.

### Idempotency

- Deterministic idempotency keys prevent duplicates
- Adapters check proof_publications before publishing
- Delivery queue enforces idempotency at queue level

## Configuration

### Setting Up Rules

1. Create `proof_targets` for external systems
2. Create `proof_publication_rules` matching subject types/states
3. Configure adapters (env vars or config_ref)

### Example Rule

```sql
INSERT INTO proof_publication_rules (
  organization_id,
  system_name,
  match_subject_types,
  match_states,
  min_finality,
  require_canonical,
  publication_type,
  template_key
) VALUES (
  'org-123',
  'jira',
  '["subscription", "invoice"]'::jsonb,
  '["subscription_cancelled", "invoice_paid"]'::jsonb,
  'firm',
  true,
  'comment',
  'firm_notice'
);
```

## Default Publication Hardening (Mass Launch)

Operational behaviour for default publications: triggers, destination resolution, status machine, safety policy, observability, and idempotency.

### 1. Default publication triggers

- Default publication **only runs** when:
  - Settlement is **canonical** and **irreversible** (or reliance === must_rely).
  - **Explicit rule matching produced zero intents** (rules override default).
- Trigger point: after `computePublicationPlan()` in settlement finalization; if the plan is empty and the settlement is irreversible + canonical, `buildDefaultPublicationPlan()` runs.

### 2. Default destination resolution

Provider-specific resolution (no silent skip; missing destination is recorded as skipped):

- **Slack:** Use `default_destination_ref` if set → else discover **#executionos** channel (cached 7 days) → else DM the installer (`authed_user.id`) if available → else **skipped** (reason: missing_destination).
- **Jira:** Use `default_destination_ref` if set → else **read-only** JQL search for most recently updated issue in last 24h (cached 7 days) → else **skipped**.
- **Zendesk:** **Explicit only.** Use `default_destination_ref` if set → else **skipped** (reason: missing_destination).

Discovery is rate-limited and skipped when guardian is degraded/unsafe/halted. Cached refs are stored in `org_connections.metadata` (`cached_default_destination_ref`, `cached_default_destination_expires_at`).

### 3. Status machine and self-healing

- **Status values:** `planned` | `queued` | `sent` | `failed` | `skipped`.
- **Transitions:**
  - **planned → queued:** When delivery is enqueued; `delivery_id` is set.
  - **queued → sent:** On adapter success (or delivery already completed).
  - **queued → failed:** On permanent failure after max attempts, or transient failure with backoff.
  - **planned → skipped:** When destination resolution fails (no delivery enqueued).

**Self-healing:** Rows with `status = 'planned'` and no `delivery_id` are processed by the proof-publications cron: it enqueues delivery once and sets `status = 'queued'` and `delivery_id`. On transient enqueue failure, the cron updates `attempts`, `next_retry_at`, and `last_error` so the row is retried later. Duplicate enqueue for the same row is prevented by processing and status update.

**Reasons in detail_json:** Skip reasons are stored in `proof_publications.detail_json` for `status = 'skipped'`: `skip_reason` (e.g. `missing_destination`, `guardian_degraded_zendesk_blocked`, `guardian_degraded_destructive_blocked`, `guardian_blocked`, `explicit`), `provider`, `connection_id`, `destination_ref_present`. No secrets or PII.

### 4. Safety policy

- **Guardian unsafe/halted:** All default publications **blocked** (no intent created; policy check before destination resolution).
- **Guardian degraded:** Only **non-destructive** publications allowed:
  - **Allowed:** Slack `message`, Jira `comment`.
  - **Blocked:** Zendesk; any `field_update` / transition / destructive type.
- **No truth modification:** OperationalState and settlement truth are never changed; only closure blocks (deterministic, no PII) are published downstream.

Implemented in `lib/proof-propagation/publication-policy.ts` (`isPublicationAllowed`).

### 5. Observability

- **Metrics (protocol_metrics, 7d window) and where emitted:**
  - `default_publications_planned_7d` — intents created (planned). Emitted in `lib/proof-propagation/engine.ts` when enqueuePublications creates planned records.
  - `default_publications_sent_7d` — successfully sent. Emitted in `app/api/cron/proof-publications/route.ts` when adapter publish succeeds and publication is marked sent.
  - `default_publications_skipped_missing_destination_7d` — skipped due to missing destination. Emitted in `lib/proof-propagation/engine.ts` inside `buildDefaultPublicationPlan()` when resolution returns `reason === 'missing_destination'`.
  - `default_publications_skipped_guardian_degraded_7d` — skipped due to guardian degraded policy (e.g. Zendesk blocked, destructive type blocked). Emitted in `buildDefaultPublicationPlan()` when `isPublicationAllowed` returns a reason starting with `guardian_degraded`.
  - `default_publications_failed_7d` — failed after retries. Emitted in proof-publications cron when publication is marked failed after max attempts.

- **Admin UI** (`/internal/proof-propagation`): Success rate (last 7d), top skip reasons, time-to-publish distribution (bucketed). No marketing; operational only.

### 6. Idempotency guarantees

- **idempotency_key:** Unique per (organization, system, target, execution_event_id, publication_type, template_key). Enforced by `proof_publications.idempotency_key` UNIQUE.
- **enqueueDelivery:** Uses same idempotency key; duplicate enqueue for same key does not create a second delivery.
- **Destination changes do NOT create duplicates:** Key is fixed at intent creation; later changes to default_destination_ref do not re-publish the same event.

---

## Admin UI

**Route:** `/internal/proof-propagation`

Shows:
- Adapter status (available/unavailable)
- Publication rules list
- Last 50 publications
- Recent failures
- Default publication success rate (last 7d), top skip reasons, time-to-publish (when implemented)

Simple, factual view for debugging.

## Testing

**Test Coverage:**
- Publication plan matches rules
- min_finality/canonical/reliance gating works
- idempotency_key deterministic
- Adapter publish called once even on retry
- Payload PII validation blocks unsafe publish

## Definition of Done

✅ When a settlement becomes irreversible, a Jira ticket automatically receives a comment containing the verification link + execution_event_id.

✅ Publishing is idempotent even with retries.

✅ No PII is posted externally.

✅ All outbound traffic goes through delivery signing + replay protection.

✅ Failing adapters do not break protocol; they only create internal publication failures.

## Success Criteria

**Viral Spread:** ExecutionOS verification links appear automatically in external systems during normal operations.

**No Trust Required:** External systems don't need to "trust" ExecutionOS; they can just store the reference.

**Operational Referencing:** Links appear where disputes/approvals happen, creating adoption pressure through clarity.

---

**This is NOT marketing. This is evidence infrastructure.**
