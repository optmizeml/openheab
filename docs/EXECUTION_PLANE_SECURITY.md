# Execution Plane Security

## Overview

ExecutionOS enforces **execution plane safety**: no execution may occur when the contract forbids it. Guardian and plan-engine enforce these rules; this document describes the checks and hardening.

## Safety Gates (Absolute)

- **assumed=true** OR **reliance=must_rely** OR **finality=irreversible** → **NO execution** (plan-engine returns `plane=none`).
- **Guardian unsafe/halted** → NO execution.
- **Guardian degraded** → ONLY non-destructive actions (comment, note, message, attach_reference).

## Guardian Check: Execution Plane Safety

**File:** `lib/guardian/checks/execution-plane-safety.ts`

- Joins `connector_action_records` to `execution_events` (by `execution_event_id`).
- **Violation:** Any connector action record whose execution event had `finality_level = 'irreversible'` or `reliance_level = 'must_rely'`.
- On violation: **critical** result; report includes affected record IDs and event IDs.
- Repeated or systemic violations should move guardian mode to **unsafe** or **halted** (orchestrator logic).

## Closure Blocks and PII

- Closure blocks and receipt artifacts must pass PII validators before publish.
- No PII in closure blocks, receipts, or publications (see PROOF_PROPAGATION_ENGINE.md and receipt artifact validation).

## Device Token Rotation and Revoke

- **POST /api/sidecar/device/refresh** (auth required): Issues a new device token and sets `last_token_issued_at` on the device registration.
- **Verification:** `verifyDeviceToken(token, { lastTokenIssuedAt })` rejects tokens whose `iat` is older than `last_token_issued_at` minus a small skew (60s).
- Plan, report, and stream routes fetch `last_token_issued_at` and pass it into verification; rotated tokens return 401 with message "Device token was rotated; use refresh endpoint".

- **POST /api/sidecar/device/revoke** (auth required): Sets `revoked_at` on the device registration. Plan, report, and stream routes reject requests when `revoked_at` is non-null (401 "Device was revoked"). Re-registering the same device (POST /api/sidecar/device/register) clears `revoked_at` so the device can be used again.

## Runtime-Node Token Binding

- Runtime-node token set must use device token and org+device binding.
- See RUNTIME_NODE_DEPLOYMENT.md and UNIVERSAL_RUNTIME_MESH.md for integration.

## Kill Switches (Incident Control)

**Global Kill Switch:**
- Environment variable `EXECUTION_DISABLE_ALL=1` blocks all execution globally.
- Checked in `/api/sidecar/execute`, connector cron, autopilot cron, runtime node enqueue.
- Returns `decision: 'blocked_guardian'` with `reasonCode: 'GLOBAL_DISABLED'`.

**Per-Org Kill Switch:**
- Table: `org_execution_overrides` with `execution_disabled`, `reason_code`, `updated_at`.
- When `execution_disabled = true`, all execution for that org is blocked.
- Returns `decision: 'blocked_guardian'` with `reasonCode` from `reason_code` column (e.g., `'INCIDENT'`, `'MAINTENANCE'`).

**UI:**
- Extension panel shows "Execution paused by system safety" banner when kill switch active.
- Execution health page (`/org/[id]/integrations/execution/health`) displays kill switch status.
- No panic language; calm, factual messaging.

## Abuse Defense (Pairing)

**Rate Limits:**
- Session creation: 30/hour per user, 60/hour per IP hash.
- Claim: 30/hour per user, 60/hour per IP hash.
- IP hashing uses HMAC-SHA256 (no raw IP storage).
- Returns structured error with `retryAfterSeconds`; no tokens shown.

**Pairing Session GC:**
- Cron endpoint `/api/cron/pairing-gc` deletes expired sessions older than 24h.
- Runs automatically via scheduled cron job.
