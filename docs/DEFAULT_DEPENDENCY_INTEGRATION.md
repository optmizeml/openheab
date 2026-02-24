# Default Dependency Integration

## Overview

The Default Network Effect Layer (DNEL) makes ExecutionOS "default install" behavior happen naturally through:

1. **Subject Binding Registry** — Tracks where subjects are bound (device/connection) for autopilot routing
2. **Autopilot Binding Preference** — Routes intents using bindings to prefer the right execution plane
3. **Default Publication** — Automatically publishes closure blocks to connected systems when outcomes finalize

## Subject Binding Registry

### Table: `subject_bindings`

Stores bindings between subjects and execution planes (devices/connections).

**Columns:**
- `organization_id` — Organization owning the binding
- `device_id` — Sidecar device (nullable)
- `connection_id` — Connector connection (nullable)
- `subject_type` — Type of subject (e.g., "task", "onboarding")
- `subject_fingerprint` — Fingerprint of subject (no PII)
- `provider_hint` — Provider hint (slack|jira|zendesk|salesforce|okta|google|stripe|microsoft|web)
- `tab_context_hash` — Tab context hash for sidecar bindings (nullable)
- `created_at` — When binding was created

**Rules:**
- Either `device_id` OR `connection_id` must be set (not both)
- No PII stored; fingerprint-only
- Created by:
  - Sidecar panel "Save subject for this tab" → writes `device_id` + `tab_context_hash`
  - Connector UI → writes `connection_id` + `provider_hint`
  - Autopilot can use bindings to resolve where to execute

### API: `POST /api/sidecar/binding`

Creates a subject binding from the sidecar extension.

**Body:**
```json
{
  "subject_type": "task",
  "subject_fingerprint": "fp-123",
  "tab_context_hash": "tab-abc",
  "provider_hint": "web"
}
```

**Auth:** Device token (Bearer)

## Autopilot Binding Preference

When autopilot routes a pending intent:

1. **Get best binding** for subject using `getBestBindingForRouting()`
2. **Prefer connector plane** if binding has `connection_id` matching `provider_hint`
3. **Else prefer sidecar** if `device_id` binding exists and `tab_context_hash` matches current
4. **Else runtime_node** if available and bound
5. **Else create feed event:** "Manual login required to continue execution."

Autopilot also:
- Emits feed events on every route decision (planned/enqueued/blocked/skipped)
- Respects `max_actions_per_hour` and `quiet_hours`
- NEVER executes outside scope-allowed planes

## Default Publication

When a settlement becomes `irreversible` + `canonical`:

1. **Feed event:** "Outcome finalized — proof published."
2. **Default publication** publishes closure blocks to:
   - Slack: `#executionos` channel or DM installer
   - Jira: Recent issue (24h)
   - Salesforce: CaseComment if binding exists
   - Microsoft Teams: If available
   - Zendesk: Skip unless explicit destination
   - Okta: Skip (only internal reference note)

**Publication uses:**
- Subject bindings to find preferred destinations
- Default destination resolution for fallback logic
- Publication policy gates (guardian mode, finality, reliance)

## Safety

- Execution remains scope-gated, contract-gated, and guardian-gated
- No PII in bindings (fingerprint-only)
- Bindings are organization-scoped (RLS)
- Default publication respects guardian mode (degraded = skip discovery)
