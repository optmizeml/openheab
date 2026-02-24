# Execution Proof Trail (Phase 43)

Audit-grade record of what ran, on which plane, and with what outcome. No PII in stored detail.

## Tables

- **execution_runs**: org_id, execution_event_id, plane, status (running | succeeded | failed | skipped), started_at, finished_at, last_error_code, idempotency_key.
- **execution_run_steps**: run_id, step_index, action_key, provider, result_status, safe_detail_json (sanitized; no PII).

## Library

- `startRun(supabase, { orgId, executionEventId, plane, idempotencyKey })` → run_id.
- `recordStep(supabase, { runId, stepIndex, actionKey, provider, resultStatus, safeDetail })` — safeDetail is sanitized via `sanitizeExecutionDetail`.
- `finishRun(supabase, { runId, status, lastErrorCode? })` — on success, appends an evidence_ledger entry with record_type = 'execution', reference_id = run_id.

## Integration

- **Connector cron**: before calling the connector client, startRun; after the action, recordStep and finishRun (succeeded or failed).
- **Sidecar report**: on each report, startRun (plane sidecar or runtime_node), recordStep (action from report), finishRun (outcome).
- Runtime-node report: same pattern as sidecar with plane runtime_node.

## API

- `GET /api/org/[id]/execution/runs?since=...` (INTERNAL_UI, org member auth): returns runs and their steps for the org, optional `since` filter, limit 100.
