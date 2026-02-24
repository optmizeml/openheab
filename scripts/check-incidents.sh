#!/bin/bash

# Check Incidents & Circuit Breakers
# 
# Queries database for incidents and circuit breaker status

set -e

echo "=========================================="
echo "Checking Incidents & Circuit Breakers"
echo "=========================================="
echo ""

cat << 'EOF'
-- Run these queries in Supabase SQL Editor:

-- 1. Top failing connectors (last 24h)
SELECT 
  connector_id,
  COUNT(*) as error_count,
  MAX(created_at) as last_error
FROM connector_incidents
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY connector_id
ORDER BY error_count DESC
LIMIT 10;

-- 2. Tripped circuit breakers
SELECT 
  connector_id,
  tripped,
  tripped_at,
  reason,
  reset_at
FROM circuit_breakers
WHERE tripped = true
ORDER BY tripped_at DESC;

-- 3. Recent incidents (last 50)
SELECT 
  connector_id,
  action,
  error,
  created_at
FROM connector_incidents
ORDER BY created_at DESC
LIMIT 50;

-- 4. Failure budget status
SELECT 
  connector_id,
  COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour') as errors_last_hour,
  COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as errors_last_day
FROM connector_incidents
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY connector_id
HAVING 
  COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour') >= 10
  OR COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') >= 50;
EOF

echo ""
echo "Or visit: http://localhost:3000/dev/incidents"
