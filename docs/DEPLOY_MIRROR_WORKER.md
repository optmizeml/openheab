# Mirror Worker Deployment Guide

## Overview

Mirror Worker subscribes to ExecutionOS state stream and applies it to a local database. Supports SQLite (default) and Postgres.

## Health & Readiness

- `GET /health` - Overall health (200 = healthy, 503 = degraded)
- `GET /ready` - Readiness for Kubernetes (200 = ready, 503 = not ready)
- `GET /metrics` - Prometheus metrics

Health response includes:
- `status`: 'healthy' | 'degraded' | 'unhealthy'
- `eventsProcessed`: Total events processed
- `uptime`: Uptime in seconds
- `errors`: Array of recent errors
- `replayInProgress`: Whether replay is running
- `lastIngestionTime`: ISO timestamp of last event ingestion
- `lastEmitTime`: ISO timestamp of last emission (if applicable)

## Environment Variables

**Required:**
- `EXECUTIONOS_ORGANIZATION_ID` - Your organization ID
- `EXECUTIONOS_EXTERNAL_SYSTEM` - Your system identifier

**Optional:**
- `EXECUTIONOS_API_URL` - ExecutionOS API URL (default: https://api.executionos.com)
- `EXECUTIONOS_API_KEY` - API key for authentication
- `DATABASE_URL` - Postgres connection string (if using Postgres)
- `SQLITE_DB_PATH` - SQLite database path (default: ./mirror-worker.db)
- `SUBJECT_TYPES` - Comma-separated subject types to subscribe to
- `FINALITY_LEVELS` - Comma-separated finality levels (soft,firm,irreversible)
- `REPLAY_ON_BOOT` - Replay from checkpoint on boot (default: true)
- `HEALTH_CHECK_PORT` - HTTP server port (default: 3000)

## Docker Compose

```yaml
version: '3.8'

services:
  mirror-worker:
    image: executionos/mirror-worker:latest
    environment:
      EXECUTIONOS_ORGANIZATION_ID: ${EXECUTIONOS_ORGANIZATION_ID}
      EXECUTIONOS_EXTERNAL_SYSTEM: ${EXECUTIONOS_EXTERNAL_SYSTEM}
      EXECUTIONOS_API_URL: ${EXECUTIONOS_API_URL:-https://api.executionos.com}
      EXECUTIONOS_API_KEY: ${EXECUTIONOS_API_KEY}
      DATABASE_URL: ${DATABASE_URL}
      HEALTH_CHECK_PORT: 3000
    ports:
      - "3000:3000"
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
    restart: unless-stopped
```

## Kubernetes Deployment

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: executionos-mirror-worker
spec:
  replicas: 1
  selector:
    matchLabels:
      app: executionos-mirror-worker
  template:
    metadata:
      labels:
        app: executionos-mirror-worker
    spec:
      containers:
      - name: mirror-worker
        image: executionos/mirror-worker:latest
        env:
        - name: EXECUTIONOS_ORGANIZATION_ID
          valueFrom:
            secretKeyRef:
              name: executionos-secrets
              key: organization-id
        - name: EXECUTIONOS_EXTERNAL_SYSTEM
          valueFrom:
            secretKeyRef:
              name: executionos-secrets
              key: external-system
        - name: EXECUTIONOS_API_KEY
          valueFrom:
            secretKeyRef:
              name: executionos-secrets
              key: api-key
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: executionos-secrets
              key: database-url
        ports:
        - containerPort: 3000
          name: http
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 30
        readinessProbe:
          httpGet:
            path: /ready
            port: 3000
          initialDelaySeconds: 10
          periodSeconds: 10
        resources:
          requests:
            memory: "128Mi"
            cpu: "100m"
          limits:
            memory: "512Mi"
            cpu: "500m"
---
apiVersion: v1
kind: Service
metadata:
  name: executionos-mirror-worker
spec:
  selector:
    app: executionos-mirror-worker
  ports:
  - port: 3000
    targetPort: 3000
  type: ClusterIP
```

## Strict Mode

For production deployments, enable strict mode:

```bash
export EXECUTIONOS_STRICT_MODE=1
```

Strict mode enforces:
- Contract gates (no execution on assumed/must_rely/irreversible)
- Idempotency checks
- Replay protection

## Monitoring

Key metrics to monitor:
- `mirror_worker_events_processed` - Total events processed
- `mirror_worker_errors_total` - Total errors
- `mirror_worker_replay_in_progress` - Whether replay is running
- `mirror_worker_uptime_seconds` - Worker uptime

Health check should verify:
- `lastIngestionTime` is recent (< 5 minutes old)
- `status` is 'healthy'
- `errors` array is empty or small

## Troubleshooting

### Worker not processing events
1. Check `/health` endpoint
2. Check logs for SSE connection errors
3. Verify `EXECUTIONOS_API_KEY` is set correctly
4. Verify `EXECUTIONOS_ORGANIZATION_ID` matches your org

### Replay taking too long
1. Check database connection
2. Set `REPLAY_ON_BOOT=false` for faster startup
3. Check checkpoint is being saved correctly

### Contract violations
1. Check logs for "Write blocked" messages
2. Verify adapter enforces irreversible finality
3. Check that assumed states skip local execution

## SLO Targets

- **Uptime**: 99.9% (8.76 hours downtime/year)
- **Event processing latency**: < 5 seconds from event to local DB
- **Health check response**: < 100ms
- **Replay time**: < 10 minutes for 7-day checkpoint
