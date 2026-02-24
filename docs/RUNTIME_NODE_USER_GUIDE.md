# Runtime Node User Guide

ExecutionOS Runtime Node: Desktop service for executing BrowserActionPlan via Playwright.

## Installation

```bash
cd packages/runtime-node
npm install
npm run build
```

## Configuration

Set environment variables:

- `RUNTIME_NODE_PORT` (default: 3001) - Local HTTP server port
- `EXECUTIONOS_BASE_URL` (default: http://localhost:3000) - ExecutionOS backend URL
- `DEVICE_TOKEN` - Ephemeral token from `/api/sidecar/device/register` (set via `/setToken` endpoint or env)
- `BROWSER_PROFILE_PATH` (optional) - Path to browser profile directory (uses default if not set)
- `RUNTIME_DB_PATH` (default: ./runtime.db) - SQLite database path

## Running

### Development
```bash
npm run dev
```

### Production
```bash
npm start
```

## Getting a Device Token

1. Log into ExecutionOS in your browser
2. Call `POST /api/sidecar/device/register` with:
   ```json
   {
     "organizationId": "your-org-id",
     "deviceId": "unique-device-id"
   }
   ```
3. Response includes `token` (TTL 10 minutes)
4. Set token via:
   - Environment: `DEVICE_TOKEN=...`
   - HTTP: `POST /setToken` with `{ "token": "..." }`

## Profile Selection

Runtime node uses Playwright with Chromium. To use your existing browser profile:

1. Find your Chrome profile path:
   - macOS: `~/Library/Application Support/Google/Chrome/Default`
   - Linux: `~/.config/google-chrome/Default`
   - Windows: `%LOCALAPPDATA%\Google\Chrome\User Data\Default`

2. Set `BROWSER_PROFILE_PATH` to that directory

**Note**: Playwright will launch a separate browser instance. Session cookies from your main browser are not automatically shared unless you copy the profile.

## Security Model

- **No cookie exfiltration**: Runtime node never uploads cookies or session data
- **Proof hashes only**: Only hash references and action outcomes are sent to ExecutionOS
- **Local encryption**: Device token stored locally (encrypted if configured)
- **No screenshots**: By default, no screenshots are uploaded (configurable)

## Troubleshooting

### "Invalid or expired device token"
- Token expires after 10 minutes
- Re-register device to get a new token

### "Manual login required"
- Password field detected in plan
- User must log in manually in the browser
- Runtime node will report `manual_login_required` state

### Queue not processing
- Check `/health` endpoint
- Check `/metrics` for queue size
- Verify device token is set and valid

### Browser profile not working
- Ensure profile path is correct
- Check file permissions
- Try without profile path first (uses default)

## Health Checks

- `GET /health` - Basic health check
- `GET /ready` - Readiness check
- `GET /metrics` - Queue and executor metrics

## API Endpoints

- `POST /enqueuePlan` - Enqueue a plan (idempotent by plan hash)
- `POST /reportResult` - Report execution result to ExecutionOS
- `POST /setToken` - Set device token
