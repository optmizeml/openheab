# Execution Scopes (Phase 42)

Execution (connectors, sidecar, runtime) is gated by **execution scopes**. No connector, sidecar, or runtime execution runs without an enabled scope binding.

## Tables

- **execution_scopes**: org-level scope definitions (scope_key, description, allowed_planes[], allowed_action_keys[]). Empty arrays mean "allow all" for that dimension.
- **connection_scope_bindings**: links a connection (connectors plane) to a scope; enabled = true to allow.
- **device_scope_bindings**: links a device (sidecar or runtime) to a scope; enabled, is_runtime to distinguish browser vs desktop.

## Library

- `getScopesForConnection(supabase, connectionId)` → enabled bindings for that connection.
- `getScopesForDevice(supabase, organizationId, deviceId, isRuntime)` → enabled bindings for that device.
- `isPlaneAllowedByScopes(plane, bindings)` → whether any binding allows the plane (for plan-engine plane selection).
- `isActionAllowedByScopes(plane, actionKey, bindings)` → whether execution of that action on that plane is allowed (for cron/sidecar before executing).

## Plan engine

When `scopeAllowedPlanes` is passed to `computeExecutionPlan`, the chosen plane must be in that list; otherwise the result is `plane: 'none'`, `reason: 'missing_scope_binding'`, `manualLoginRequired: false`.

## Callers

- Connector cron: before executing, resolve scopes for the connection; if action not allowed, mark failed and increment `execution_blocked_missing_scope_7d`.
- Repair orchestrator: when computing plan for repair, resolve scopes from connection or device and pass `scopeAllowedPlanes`.
- Sidecar plan: resolve device scopes; if sidecar plane not allowed, return no plan and reason `missing_scope_binding`.

## Persistence (Migration 181)

Direct storage per connection/device for simpler UI management:

- **execution_scopes_connections**: `connection_id` (PK), `scopes_json` (JSONB with `allowed_action_keys`, `allowed_planes`), `updated_at`.
- **execution_scopes_devices**: `organization_id`, `device_id` (PK), `scopes_json` (JSONB), `updated_at`.

`getScopesForConnection` and `getScopesForDevice` read from persistence tables first, then fall back to bindings if missing.

## UI Rules

- **Settings page**: `/org/[id]/integrations/execution/settings` shows connectors and devices with checkbox groups for safe/destructive actions.
- **Quick actions**: "Enable safe scopes everywhere" and "Disable all destructive scopes" buttons.
- **Per-connection**: Checkboxes for safe actions (default enabled) and destructive actions (default disabled).
- **Per-device**: Checkboxes for allowed planes (sidecar, runtime_node).
- **API**: `POST /api/org/[id]/execution/settings/scopes` with `{ target: 'connection'|'device', id, scopesPatch }` persists changes and records feed event.
