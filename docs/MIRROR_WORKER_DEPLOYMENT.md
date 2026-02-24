# Mirror Worker Deployment Guide

Deploy ExecutionOS Mirror Worker to Render, Fly.io, or AWS ECS.

---

## RENDER

### 1. Create `render.yaml`

```yaml
services:
  - type: web
    name: executionos-mirror-worker
    env: docker
    dockerfilePath: ./packages/mirror-worker/Dockerfile
    envVars:
      - key: EXECUTIONOS_ORGANIZATION_ID
        sync: false
      - key: EXECUTIONOS_EXTERNAL_SYSTEM
        sync: false
      - key: EXECUTIONOS_API_URL
        value: https://api.executionos.com
      - key: EXECUTIONOS_API_KEY
        sync: false
      - key: DATABASE_URL
        sync: false
      - key: HEALTH_CHECK_PORT
        value: 3000
    healthCheckPath: /health
```

### 2. Deploy

```bash
render deploy
```

---

## FLY.IO

### 1. Create `fly.toml`

```toml
app = "executionos-mirror-worker"
primary_region = "iad"

[build]
  dockerfile = "./packages/mirror-worker/Dockerfile"

[env]
  EXECUTIONOS_API_URL = "https://api.executionos.com"
  HEALTH_CHECK_PORT = "3000"

[[services]]
  internal_port = 3000
  protocol = "tcp"

  [[services.ports]]
    port = 80
    handlers = ["http"]
    force_https = true

  [[services.http_checks]]
    interval = "10s"
    timeout = "2s"
    grace_period = "5s"
    method = "GET"
    path = "/health"
```

### 2. Deploy

```bash
fly launch
fly secrets set EXECUTIONOS_ORGANIZATION_ID=your-org-id
fly secrets set EXECUTIONOS_EXTERNAL_SYSTEM=your-system
fly secrets set EXECUTIONOS_API_KEY=your-key
fly secrets set DATABASE_URL=your-db-url
fly deploy
```

---

## AWS ECS (Fargate)

### 1. Create Task Definition

```json
{
  "family": "executionos-mirror-worker",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "512",
  "containerDefinitions": [
    {
      "name": "mirror-worker",
      "image": "your-ecr-repo/mirror-worker:latest",
      "essential": true,
      "portMappings": [
        {
          "containerPort": 3000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "EXECUTIONOS_API_URL",
          "value": "https://api.executionos.com"
        },
        {
          "name": "HEALTH_CHECK_PORT",
          "value": "3000"
        }
      ],
      "secrets": [
        {
          "name": "EXECUTIONOS_ORGANIZATION_ID",
          "valueFrom": "arn:aws:secretsmanager:region:account:secret:executionos/org-id"
        },
        {
          "name": "EXECUTIONOS_EXTERNAL_SYSTEM",
          "valueFrom": "arn:aws:secretsmanager:region:account:secret:executionos/system"
        },
        {
          "name": "EXECUTIONOS_API_KEY",
          "valueFrom": "arn:aws:secretsmanager:region:account:secret:executionos/api-key"
        },
        {
          "name": "DATABASE_URL",
          "valueFrom": "arn:aws:secretsmanager:region:account:secret:executionos/db-url"
        }
      ],
      "healthCheck": {
        "command": ["CMD-SHELL", "curl -f http://localhost:3000/health || exit 1"],
        "interval": 30,
        "timeout": 5,
        "retries": 3
      },
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/executionos-mirror-worker",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]
}
```

### 2. Deploy

```bash
# Build and push image
docker build -t mirror-worker ./packages/mirror-worker
docker tag mirror-worker:latest your-ecr-repo/mirror-worker:latest
docker push your-ecr-repo/mirror-worker:latest

# Register task definition
aws ecs register-task-definition --cli-input-json file://task-definition.json

# Create service
aws ecs create-service \
  --cluster your-cluster \
  --service-name executionos-mirror-worker \
  --task-definition executionos-mirror-worker \
  --desired-count 1 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[subnet-xxx],securityGroups=[sg-xxx],assignPublicIp=ENABLED}"
```

---

## KUBERNETES

### 1. Create Deployment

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
        image: your-registry/mirror-worker:latest
        ports:
        - containerPort: 3000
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
        - name: EXECUTIONOS_API_URL
          value: "https://api.executionos.com"
        - name: HEALTH_CHECK_PORT
          value: "3000"
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /ready
            port: 3000
          initialDelaySeconds: 10
          periodSeconds: 5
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

### 2. Deploy

```bash
kubectl apply -f deployment.yaml
```

---

## HEALTH CHECKS

All deployments should monitor:

- `GET /health` - Overall health (200 = healthy, 503 = degraded/unhealthy)
- `GET /ready` - Readiness (200 = ready, 503 = not ready)
- `GET /metrics` - Prometheus metrics

---

## MONITORING

Key metrics to monitor:

- `mirror_worker_events_processed` - Total events processed
- `mirror_worker_errors_total` - Total errors
- `mirror_worker_replay_in_progress` - Whether replay is running
- `mirror_worker_uptime_seconds` - Worker uptime

---

## TROUBLESHOOTING

### Worker not processing events

1. Check `/health` endpoint
2. Check logs for SSE connection errors
3. Verify `EXECUTIONOS_API_KEY` is set correctly
4. Verify `EXECUTIONOS_ORGANIZATION_ID` matches your org

### Replay taking too long

1. Check database connection
2. Reduce `REPLAY_ON_BOOT` to false for faster startup
3. Check checkpoint is being saved correctly

### Contract violations

1. Check logs for "Write blocked" messages
2. Verify adapter enforces irreversible finality
3. Check that assumed states skip local execution

---

**Deployment Complete. Worker Running. State Mirroring Active.**
