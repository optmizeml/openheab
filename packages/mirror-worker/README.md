# ExecutionOS Mirror Worker

Deployable service for passive state mirroring. Subscribes to ExecutionOS state stream and applies it to local database.

## Quick Start

```bash
# Install dependencies
npm install

# Set environment variables
export EXECUTIONOS_ORGANIZATION_ID="your-org-id"
export EXECUTIONOS_EXTERNAL_SYSTEM="your-system"
export EXECUTIONOS_API_URL="https://api.executionos.com"
export EXECUTIONOS_API_KEY="your-api-key"

# Use SQLite (default)
export SQLITE_DB_PATH="./mirror.db"

# Or use Postgres
export DATABASE_URL="postgres://user:pass@host:5432/db"

# Start worker
npm start
```

## Environment Variables

- `EXECUTIONOS_ORGANIZATION_ID` (required) - Your organization ID
- `EXECUTIONOS_EXTERNAL_SYSTEM` (required) - Your system identifier
- `EXECUTIONOS_API_URL` (optional) - ExecutionOS API URL (default: https://api.executionos.com)
- `EXECUTIONOS_API_KEY` (optional) - API key for authentication
- `DATABASE_URL` (optional) - Postgres connection string
- `SQLITE_DB_PATH` (optional) - SQLite database path (default: ./mirror-worker.db)
- `SUBJECT_TYPES` (optional) - Comma-separated subject types to subscribe to
- `FINALITY_LEVELS` (optional) - Comma-separated finality levels (soft,firm,irreversible)
- `REPLAY_ON_BOOT` (optional) - Replay from checkpoint on boot (default: true)
- `HEALTH_CHECK_PORT` (optional) - HTTP server port (default: 3000)

## Endpoints

- `GET /health` - Health status
- `GET /ready` - Readiness check (for Kubernetes)
- `GET /metrics` - Prometheus metrics

## Contract Enforcement

The worker automatically enforces ExecutionOS contracts:

- **Irreversible finality** → Write-protects subject in database
- **Assumed state** → Logs that local execution should be skipped
- **Native authority** → Logs that local automation should be disabled
- **Conflict state** → Logs warning to halt operations

## Determinism Test

```bash
npm run test:determinism
```

Verifies that replaying the same states twice produces identical database state hashes.

## Deployment

See `docs/MIRROR_WORKER_DEPLOYMENT.md` for deployment guides (Render, Fly.io, ECS).
