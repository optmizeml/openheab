#!/bin/bash

# Monitor Health Check
# 
# Continuously monitors health endpoint and alerts on issues

set -e

HEALTH_URL="${1:-http://localhost:3000/api/healthz}"
INTERVAL="${2:-30}" # seconds

echo "=========================================="
echo "Monitoring Health Check"
echo "=========================================="
echo "URL: $HEALTH_URL"
echo "Interval: ${INTERVAL}s"
echo ""
echo "Press Ctrl+C to stop"
echo ""

while true; do
    TIMESTAMP=$(date '+%Y-%m-%d %H:%M:%S')
    
    RESPONSE=$(curl -s "$HEALTH_URL" || echo '{"status":"error","error":"Connection failed"}')
    STATUS=$(echo "$RESPONSE" | jq -r '.status' 2>/dev/null || echo "error")
    
    if [ "$STATUS" = "ok" ]; then
        echo "[$TIMESTAMP] ✅ OK"
    elif [ "$STATUS" = "degraded" ]; then
        echo "[$TIMESTAMP] ⚠️  DEGRADED"
        echo "$RESPONSE" | jq '.validation' 2>/dev/null || echo "$RESPONSE"
    else
        echo "[$TIMESTAMP] ❌ ERROR"
        echo "$RESPONSE" | jq '.' 2>/dev/null || echo "$RESPONSE"
    fi
    
    sleep "$INTERVAL"
done
