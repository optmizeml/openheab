# Universal Runtime Mesh

ExecutionOS executes real work after the user manually logs in, on any device. No credentials are stored in runtimes; connectors use AEAD for OAuth. All execution is bounded, deterministic, idempotent, and provable.

## Components

- **Browser sidecar** (`packages/sidecar-extension`): MV3 extension. Connects via ephemeral device token (TTL 10 min). Assist overlay, bounded action runner (click/type/select; hard stop before password), observation mode (allowlisted fields, no PII).
- **Backend** (`/api/sidecar/*`): Internal, allowlisted. Register device (returns token), plan (OperationalState + optional BrowserActionPlan), report (observed state → drift/repair), stream (SSE).
- **Desktop runtime node** (`packages/runtime-node`): Optional. Local queue/checkpoint, Playwright with local browser profile, HTTP bridge for extension. /health, /ready, /metrics. No cookie exfiltration.
- **Drift and repair**: `lib/reality/diff-engine.ts` (observed vs operational → status, repairAllowed, recommendedRepairPlane). `lib/reality/repair-orchestrator.ts` enqueues to cloud (connector_execution_queue), browser (sidecar_plan_requests), or desktop with deterministic idempotency keys.

## Protocol

- External protocol endpoints return only OperationalState (or arrays). Evidence/verification endpoints are allowlisted.
- Sidecar endpoints are internal (org/auth or device token); they may return plan objects and internal payloads.
- Guardian: unsafe/halted blocks all; degraded allows only non-destructive actions.
- Finality/assumption/reliance are sovereign; repair orchestrator respects them.

## Data

- `sidecar_device_registrations`: org, user, device_id, last_seen_at. Token not stored.
- `sidecar_plan_requests`: pending plans for browser/desktop; idempotency_key for dedupe.
- `sidecar_observed_states`: last observed state per device/subject.
- `divergence_records`: when observed ≠ operational; status open/repair_queued/resolved/conflict.

## Idempotency

- Connector actions: `connector_action_records` and `connector_execution_queue`.
- Repair enqueues: deterministic key from org, subject, plane, connection/device.
