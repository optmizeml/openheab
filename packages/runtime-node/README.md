# ExecutionOS Runtime Node

Desktop runtime service for executing BrowserActionPlan via Playwright.

## Installation

```bash
cd packages/runtime-node
npm install
npm run build
```

## Configuration

Environment variables:
- `RUNTIME_NODE_PORT` (default: 3001)
- `EXECUTIONOS_BASE_URL` (default: http://localhost:3000)
- `DEVICE_TOKEN` (ephemeral token from /api/sidecar/device/register)
- `BROWSER_PROFILE_PATH` (optional: path to browser profile directory)
- `RUNTIME_DB_PATH` (default: ./runtime.db)

## Running

```bash
npm run dev  # Development
npm start    # Production (after build)
```

## Endpoints

- `GET /health` - Health check
- `GET /ready` - Readiness check
- `GET /metrics` - Metrics
- `POST /enqueuePlan` - Enqueue a plan (idempotent)
- `POST /reportResult` - Report execution result to ExecutionOS
- `POST /setToken` - Set device token

## Security

- No cookie exfiltration
- Local encrypted storage for device token
- Proof hashes only (no screenshots by default)
