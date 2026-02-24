# Execution Feed

Human-readable operational activity stream. Users see what the system did, why, and have a short safety window to cancel **not-yet-executed** actions. This is not logs; it is a protocol-derived, deterministic feed. No secrets, tokens, raw payloads, or PII.

## Transparency model

- **Deterministic summaries** — e.g. "Preparing to update ticket status", "Ticket status updated", "Waiting for user authentication", "Execution paused by protocol safety". No marketing language; no connector payloads.
- **Source types** — connector, sidecar, runtime, intent, settlement, autopilot.
- **Status** — info, pending, executed, skipped, blocked, failed.
- **Subject** — optional subject_type and subject_fingerprint; machine_state is sanitized only (no PII).

## Undo safety window

- Undo applies **only** to **pending** execution that has **not** started.
- When a cancellable action is queued (connector queue or sidecar plan), the feed event gets:
  - `undo_until` = now + 8 seconds
  - `undo_token` = HMAC(event_id + org_id) — client receives token to call undo API.
- **Allowed:** Cancel within the window; backend marks the queue/plan row as skipped or cancelled and the feed event as skipped.
- **Not allowed:** Undo after execution has started; undo of irreversible truth (no rollback of state, only cancellation of pending execution).

If guardian is unsafe or halted, the feed shows "Execution paused by protocol safety" and no execution runs.

## State truth vs execution actions

- **State truth** (operational state, intents, evidence ledger) is authoritative. We do **not** roll back state on undo.
- **Execution actions** (connector_execution_queue, sidecar_plan_requests) are what we cancel: set connector row to `skipped_by_contract`, sidecar plan to `cancelled`, and feed event to `skipped`. A new feed event "Pending execution cancelled" is written.

## APIs

- **GET /api/org/[id]/execution/feed?since=** — List last 200 events (session auth). Pending events with `undo_until` in the future include a computed `undo_token`.
- **GET /api/org/[id]/execution/feed/stream** — SSE of new events (session auth).
- **POST /api/org/[id]/execution/undo** — Body: `{ event_id, undo_token }`. Validates token and window, cancels queue/plan, marks event skipped (session auth).
- **GET /api/sidecar/feed** — Same feed for extension (device token auth).
- **POST /api/sidecar/undo** — Same undo for extension (device token auth).

## Database

- **execution_feed_events** — id, organization_id, created_at, source_type, execution_event_id, run_id, intent_id, subject_type, subject_fingerprint, human_summary (max 280), machine_state, undo_until, undo_token_hash, status, reference_type, reference_id.
- reference_type/reference_id link to the row that can be cancelled (connector_queue id or sidecar_plan id).

## Hooks

- **Connector router** — On enqueue: pending feed event with undo reference.
- **Connector cron** — On scope blocked: blocked event; on success: executed; on final fail: failed.
- **Sidecar report** — Step done or manual login required.
- **Sidecar/router** — On sidecar plan insert: pending feed event with undo reference.
- **Autopilot cron** — When plan routed: info event.
- **Intent resolution** — When intent fulfilled: executed; when blocked: blocked.
- **Settlement engine** — When irreversible canonical finalized: `settlement_finalized` event with status `executed` (recorded for both parties if multi-org).

## Extension panel

Activity section shows recent events with timestamp, summary, status pill (pending / done / blocked), and an Undo button with live countdown when `undo_until` is in the future. On Undo, the panel calls the sidecar undo API and refreshes the feed.

## Settlement finalized

When an irreversible canonical settlement is finalized (via settlement engine), a feed event is recorded with:
- `source_type`: `'settlement'`
- `status`: `'executed'`
- `human_summary`: `'Outcome finalized'`
- `execution_event_id`: The canonical execution event ID
- `subject_type` / `subject_fingerprint`: From the settlement

This event is recorded for both organizations if the settlement involves multiple parties.
