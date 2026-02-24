#!/bin/bash

# Jira Passive Integration — Deployment Script

set -e

echo "🚀 Deploying ExecutionOS Mirror Worker for Jira..."

# Check environment variables
if [ -z "$EXECUTIONOS_ORGANIZATION_ID" ]; then
  echo "❌ EXECUTIONOS_ORGANIZATION_ID not set"
  exit 1
fi

if [ -z "$EXECUTIONOS_EXTERNAL_SYSTEM" ]; then
  echo "❌ EXECUTIONOS_EXTERNAL_SYSTEM not set"
  exit 1
fi

if [ -z "$JIRA_API_URL" ] || [ -z "$JIRA_API_TOKEN" ] || [ -z "$JIRA_EMAIL" ]; then
  echo "❌ JIRA_API_URL, JIRA_API_TOKEN, or JIRA_EMAIL not set"
  exit 1
fi

# Build Docker image
echo "📦 Building Docker image..."
docker build -t executionos-jira-mirror-worker ../mirror-worker

# Run container
echo "🏃 Starting container..."
docker run -d \
  --name executionos-jira-mirror-worker \
  -e EXECUTIONOS_ORGANIZATION_ID="$EXECUTIONOS_ORGANIZATION_ID" \
  -e EXECUTIONOS_EXTERNAL_SYSTEM="$EXECUTIONOS_EXTERNAL_SYSTEM" \
  -e EXECUTIONOS_API_URL="${EXECUTIONOS_API_URL:-https://api.executionos.com}" \
  -e EXECUTIONOS_API_KEY="$EXECUTIONOS_API_KEY" \
  -e JIRA_API_URL="$JIRA_API_URL" \
  -e JIRA_API_TOKEN="$JIRA_API_TOKEN" \
  -e JIRA_EMAIL="$JIRA_EMAIL" \
  -e DATABASE_URL="${DATABASE_URL:-sqlite://./mirror.db}" \
  -p 3000:3000 \
  executionos-jira-mirror-worker

echo "✅ Deployment complete!"
echo "📊 Health: http://localhost:3000/health"
echo "📈 Metrics: http://localhost:3000/metrics"
