# Economic Enforcement Layer (EEL)

ExecutionOS acts as an **operational validity boundary**: external systems treat operations as invalid, reversible, or unsafe unless ExecutionOS validates them. The EEL makes ignoring ExecutionOS produce measurable operational overhead (reversals, remediation, recorded costs).

## What validity means

- **Valid** — Authoritative state confidence meets the dependency requirement; action is operationally acceptable.
- **Provisionally valid** — Confidence slightly below requirement; proceed with caution.
- **Invalid** — State contradicted or revoked; action should not be performed or should be reversed.
- **Unknown** — No verification exists for this subject.
- **Revoked** — State was explicitly revoked.

Consequence modes (headers): **none**, **reversible** (reversal possible), **dispute_risk**, **liability_risk** (e.g. when organization cannot be attributed).

## How violations are created

1. **Post-transaction monitor** (`/api/cron/operational-validity-monitor`): Finds transaction intents with decision `review` or `deny` in the last hour and creates an **operational_violation** per intent (if not already created). Each violation is attributed to `organization_id` from the intent or inferred from `authoritative_states` by subject.
2. **Manual or external**: Violations can be created via `createOperationalViolation` when an external system reports an action performed without a valid check.

Every intent and violation is attributable to an organization (or explicitly null with higher risk/consequence).

## How remediation works

1. **Remediation strategies** (`remediation_strategies`): Define per `subject_type` and `workflow_name` a **system_name** (e.g. jira, xero) and **adapter_action** (e.g. `jira.close_ticket_confirmed`), plus **min_confidence** and **requires_dispute_override**.
2. **Adapter registry**: Adapters register by system name and implement `supportsAction(actionKey)` and `execute(actionKey, payload, idempotencyKey)`.
3. **Remediation engine**: For each violation with `auto_resolution_possible`, loads the matching strategy; checks system match, confidence ≥ min_confidence, and dispute override (if required, skips auto when fallback is manual_review). If an adapter exists, calls `adapter.execute()` with idempotency; otherwise creates a dispute and/or remediation task.
4. **Idempotency**: Adapter actions are recorded in `adapter_action_records`; duplicate keys are skipped.

## External system integration

- **Pre-check**: `POST /api/authority/pre-check` with `external_system`, `intended_action`, `subject_type`, `subject_fingerprint`, optional `organization_id`. Response includes `intent_id`, `decision`, and headers **X-ExecutionOS-Operational-Validity** and **X-ExecutionOS-Consequence**. Persist `organization_id` on the intent when possible.
- **Check**: `POST /api/authority/check` for real-time allow/deny/review with same headers.
- **Subscribe**: Register in `external_subscriptions` (subject_type, callback_url, minimum_confidence). Notifications are sent via the **delivery queue** (no direct fetch): payloads are signed, idempotent, and retried with backoff.

## Delivery queue for enforcement signals

All outbound enforcement-related traffic (authority subscriptions, BTN broadcasts when URL is configured) goes through the **delivery queue**:

- **Payload wrapper**: `type`, `organizationId`, `subject`, `data`, `occurredAt`; optional signing with timestamp and nonce for replay safety.
- **Idempotency key**: `type:organizationId:subjectType:subjectFingerprint:eventHash` so duplicates are skipped (status `sent`/`completed`).
- **Dispatch** (`/api/cron/deliveries-dispatch`): Locks pending rows to `running`, sends POST to `destination_url`, then marks `sent` or `failed` and schedules retry with exponential backoff. After max attempts, delivery is marked failed and `last_error` is stored.

## Privacy guarantees

- Outbound payloads are minimal and privacy-safe: no amounts or merchant names in default payloads; subject is type + fingerprint only.
- Signing and replay window (timestamp + nonce) limit abuse.

## Internal tooling

- **/internal/enforcement** — Last 50 operational violations (org, workflow, risk, status, created_at) for debugging.
- **GET /api/reliance/economic-impact?system=...** — Economic impact message and counts (prevented cost, violations, review time saved).
