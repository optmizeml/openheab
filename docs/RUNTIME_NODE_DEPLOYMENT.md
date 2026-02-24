# Runtime Node Deployment

Desktop runtime node: optional universal fallback when the browser extension is limited or not installed. Runs on Windows, macOS, Linux.

## Role

- Local queue and checkpoint (reuse mirror-worker checkpoint adapters where applicable).
- Playwright in "assist execution" mode using the user's local browser profile (session-scoped).
- Local HTTP bridge for the sidecar extension when extension APIs are limited.
- Exposes /health, /ready, /metrics like mirror-worker.

## Security

- Local encryption for device token and checkpoint data.
- Never exfiltrate cookies; only send proof hashes and action results to the backend.
- Device token is obtained via the same flow as the extension (user logs in to ExecutionOS; backend issues token for org + user + device).

## Implementation

Package: `packages/runtime-node`. Technology: Tauri or Electron (choose fastest reliable path). Must integrate with same backend: register, plan, report. Repair plane "desktop" is supported by the repair orchestrator (sidecar_plan_requests with idempotency_key prefix `desktop|`).

## Operations

- Run as user-level process. No elevated privileges.
- Health checks: GET /health, /ready, /metrics for monitoring and load balancers.
