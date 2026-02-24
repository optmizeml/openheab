#!/bin/bash

# Check Stuck Runs
# 
# Queries database for stuck runs and recovery reports

set -e

echo "=========================================="
echo "Checking Stuck Runs"
echo "=========================================="
echo ""

# This would use Supabase CLI or direct SQL
# For now, provide SQL queries

cat << 'EOF'
-- Run these queries in Supabase SQL Editor:

-- 1. Find stuck runs (no events for 5+ minutes)
SELECT 
  r.id as run_id,
  r.user_id,
  r.status,
  r.created_at,
  r.updated_at,
  EXTRACT(EPOCH FROM (NOW() - r.updated_at)) / 60 as minutes_stuck,
  COUNT(s.id) as pending_steps
FROM execution_runs r
LEFT JOIN execution_steps s ON s.run_id = r.id AND s.status IN ('pending', 'running')
WHERE r.status = 'running'
  AND r.updated_at < NOW() - INTERVAL '5 minutes'
GROUP BY r.id, r.user_id, r.status, r.created_at, r.updated_at
ORDER BY minutes_stuck DESC;

-- 2. Recent recovery reports
SELECT 
  id,
  run_id,
  user_id,
  report,
  created_at
FROM recovery_reports
ORDER BY created_at DESC
LIMIT 10;

-- 3. Recent watchdog actions
SELECT 
  kind,
  data->>'stepId' as step_id,
  data->>'reason' as reason,
  created_at
FROM events
WHERE kind IN ('recovery_completed', 'execution_paused', 'recovery_escalation')
ORDER BY created_at DESC
LIMIT 20;
EOF

echo ""
echo "Or use the watchdog API:"
echo "  curl http://localhost:3000/api/cron/watchdog"
