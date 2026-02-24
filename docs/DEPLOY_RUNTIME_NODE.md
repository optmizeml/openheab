# Runtime Node Deployment Guide

## Overview

Runtime Node executes BrowserActionPlan via Playwright. Runs as desktop service or Docker container.

## Health & Readiness

- `GET /health` - Health check (200 = ok)
- `GET /ready` - Readiness check (200 = ready)
- `GET /metrics` - Metrics (JSON)

Metrics response includes:
- `queued_count`: Number of plans in queue
- `running_count`: Number of plans currently executing
- `successes_7d`: Success count in last 7 days (local counter)
- `fails_7d`: Failure count in last 7 days (local counter)
- `last_run_at`: ISO timestamp of last execution
- `executor_status`: 'ready' | 'busy' | 'error'

## Environment Variables

**Required:**
- `DEVICE_TOKEN` - Ephemeral token from `/api/sidecar/device/register`

**Optional:**
- `RUNTIME_NODE_PORT` - HTTP server port (default: 3001)
- `EXECUTIONOS_BASE_URL` - ExecutionOS API URL (default: http://localhost:3000)
- `BROWSER_PROFILE_PATH` - Path to browser profile directory
- `RUNTIME_DB_PATH` - SQLite database path (default: ./runtime.db)

## Desktop Mode

### Installation

```bash
cd packages/runtime-node
npm install
npm run build
```

### Running

```bash
# Development
npm run dev

# Production
npm start
```

### Register Device

1. User logs in to ExecutionOS
2. Navigate to `/org/[id]/integrations/execution/devices`
3. Click "Register Device"
4. Copy device token
5. Set token: `export DEVICE_TOKEN=<token>`
6. Start runtime node

## Docker Mode

```dockerfile
FROM node:20-slim

WORKDIR /app

# Install Playwright dependencies
RUN apt-get update && apt-get install -y \
  chromium \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --production

COPY dist ./dist

ENV RUNTIME_NODE_PORT=3001
ENV EXECUTIONOS_BASE_URL=https://app.executeos.com

EXPOSE 3001

CMD ["node", "dist/index.js"]
```

### Docker Compose

```yaml
version: '3.8'

services:
  runtime-node:
    build: .
    environment:
      DEVICE_TOKEN: ${DEVICE_TOKEN}
      RUNTIME_NODE_PORT: 3001
      EXECUTIONOS_BASE_URL: ${EXECUTIONOS_BASE_URL:-https://app.executeos.com}
      BROWSER_PROFILE_PATH: /data/browser-profile
    ports:
      - "3001:3001"
    volumes:
      - ./runtime-data:/data
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3001/health"]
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
  name: executionos-runtime-node
spec:
  replicas: 1
  selector:
    matchLabels:
      app: executionos-runtime-node
  template:
    metadata:
      labels:
        app: executionos-runtime-node
    spec:
      containers:
      - name: runtime-node
        image: executionos/runtime-node:latest
        env:
        - name: DEVICE_TOKEN
          valueFrom:
            secretKeyRef:
              name: executionos-secrets
              key: device-token
        - name: EXECUTIONOS_BASE_URL
          value: "https://app.executeos.com"
        ports:
        - containerPort: 3001
          name: http
        livenessProbe:
          httpGet:
            path: /health
            port: 3001
          initialDelaySeconds: 30
          periodSeconds: 30
        readinessProbe:
          httpGet:
            path: /ready
            port: 3001
          initialDelaySeconds: 10
          periodSeconds: 10
        resources:
          requests:
            memory: "512Mi"
            cpu: "500m"
          limits:
            memory: "2Gi"
            cpu: "2000m"
```

## Security

- Device token expires after 10 minutes
- Token must be refreshed via `/api/sidecar/device/register`
- No cookie exfiltration
- Local encrypted storage for device token
- Proof hashes only (no screenshots by default)

## Monitoring

Key metrics to monitor:
- `queued_count` - Should be < 10 under normal load
- `running_count` - Should be < 5 under normal load
- `successes_7d` - Success rate indicator
- `fails_7d` - Failure rate indicator
- `last_run_at` - Should be recent (< 5 minutes if active)

Health check should verify:
- `executor_status` is 'ready' or 'busy'
- `queued_count` is reasonable (< 50)
- `last_run_at` is recent if device is active

## Troubleshooting

### "Invalid or expired device token"
- Token expires after 10 minutes
- Re-register device to get a new token
- Set new token: `export DEVICE_TOKEN=<new-token>`

### "Manual login required"
- Password field detected in plan
- User must log in manually in the browser
- Runtime node will report `manual_login_required` state

### Queue not processing
- Check `/health` endpoint
- Check `/metrics` for queue size
- Verify device token is set and valid
- Check logs for execution errors

### Browser profile not working
- Ensure profile path is correct
- Check file permissions
- Try without profile path first (uses default)

## SLO Targets

- **Uptime**: 99.5% (43.8 hours downtime/year)
- **Queue processing latency**: < 30 seconds from enqueue to start
- **Execution latency**: < 60 seconds for simple plans
- **Health check response**: < 100ms
