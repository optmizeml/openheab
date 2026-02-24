# Autopilot Mode (Phase 44)

Autopilot runs execution only when safe conditions hold and is rate-limited per organization.

## Conditions

Autopilot is allowed only when:

- **Guardian**: normal or degraded (non-destructive only). Not when halted or unsafe.
- **Contract**: not assumed, not must_rely, not irreversible.
- **Scope**: at least one enabled scope binding exists for the execution path (connection or device).
- **Trigger**: behavior mode ≥ passive **or** there is a pending intent for the subject.

## Rate limit

- Per-org, per-hour action count is enforced via `autopilot_activity`.
- `autopilot_policies.max_actions_per_hour` (default 30) caps how many actions autopilot can enqueue per org per clock hour.

## Cron

`GET /api/cron/autopilot` (Bearer CRON_SECRET):

1. Lists orgs with `autopilot_policies.enabled = true`.
2. Skips if guardian is halted or unsafe.
3. For each org: loads pending operational intents, resolves one connection and one device, builds scope-allowed planes.
4. For each pending intent: builds operational state, runs plan engine with scope and intent flag; if plan is not none, routes execution and increments activity (respecting max_actions_per_hour).

## UI + Safety Gating

**Settings page**: `/org/[id]/integrations/execution/settings` exposes:

- **Toggle**: Enable/disable autopilot (disabled when guardian is halted/unsafe).
- **Max actions per hour**: Configurable 1-60 (default 10).
- **Quiet hours**: Optional start/end time in org timezone.
- **Status**: Shows last run time, actions count, error codes.
- **Guardian banner**: Displays current guardian mode; blocks enable when halted/unsafe.

**API**: `POST /api/org/[id]/execution/settings/autopilot` with `{ enabled, max_actions_per_hour, quiet_hours? }` updates policy and records feed event.

**Safety**: Execution is gated by scopes, manual-login stop, and never runs when assumed / must_rely / irreversible. Guardian degraded mode only allows non-destructive actions.
