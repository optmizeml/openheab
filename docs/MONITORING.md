# Monitoring Guide

## Overview

This guide covers monitoring ExecuteOS in production, including metrics, alerts, dashboards, and incident tracking.

## Monitoring Architecture

### Components

1. **Health Checks**: `/api/healthz` - System health status
2. **Incident Tracking**: `connector_incidents` table - Connector errors
3. **Circuit Breakers**: `circuit_breakers` table - Connector failure budgets
4. **Performance Metrics**: `production_metrics` table - Performance data
5. **Logs**: `production_logs` table - Structured logs
6. **Traces**: `production_traces` table - Distributed tracing

## Health Checks

### Health Check Endpoint

`GET /api/healthz`

**Checks**:
- Database connection
- Supabase connection
- External API availability (if applicable)

**Response**:
```json
{
  "status": "ok",
  "timestamp": "2026-01-30T20:00:00Z",
  "checks": [
    {
      "name": "database",
      "status": "ok",
      "duration": 45
    }
  ],
  "totalChecks": 3,
  "passed": 3,
  "degraded": 0,
  "failed": 0
}
```

### Monitoring Health Checks

**External Monitoring** (UptimeRobot, Pingdom, etc.):
- URL: `https://your-domain.com/api/healthz`
- Interval: 1 minute
- Alert if: Status != "ok" for 2+ consecutive checks

**Internal Monitoring**:
- Watchdog cron: `/api/cron/watchdog`
- Runs every 5 minutes
- Logs incidents if health check fails

## Incident Tracking

### Connector Incidents

**Table**: `connector_incidents`

**Fields**:
- `connector_id`: Which connector failed
- `action`: What action was attempted
- `error`: Error message
- `stack_trace`: Full stack trace
- `created_at`: When it happened

**Query Recent Incidents**:
```sql
SELECT * FROM connector_incidents 
WHERE created_at > NOW() - INTERVAL '24 hours'
ORDER BY created_at DESC
LIMIT 50;
```

**Incident Dashboard**: `/dev/incidents` (dev only)

### Circuit Breakers

**Table**: `circuit_breakers`

**Check Circuit Breaker Status**:
```sql
SELECT * FROM circuit_breakers WHERE tripped = true;
```

**Reset Circuit Breaker**:
```sql
UPDATE circuit_breakers 
SET tripped = false, reset_at = NOW() 
WHERE connector_id = 'connector-id';
```

## Performance Monitoring

### Key Metrics

1. **Response Latency**
   - p50, p95, p99
   - Target: p95 < 2s
   - Alert if: p95 > 5s for 5 minutes

2. **Error Rate**
   - Errors per total requests
   - Target: < 1%
   - Alert if: > 5% for 5 minutes

3. **Cache Hit Rate**
   - Cache hits / total requests
   - Target: > 80%
   - Alert if: < 50% for 10 minutes

4. **Database Query Time**
   - Average query duration
   - Target: < 100ms
   - Alert if: > 500ms for 5 minutes

5. **Model Call Latency**
   - OpenAI API response time
   - Target: p95 < 3s
   - Alert if: p95 > 10s for 5 minutes

### Performance Dashboard

**URL**: `/dev/perf` (dev only)

**Shows**:
- Operation latency breakdown
- Cache hit rates
- Model call counts
- Error rates by operation

**Query Performance Metrics**:
```sql
SELECT 
  name,
  AVG(value) as avg_value,
  PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY value) as p95_value
FROM production_metrics
WHERE name LIKE 'operation.%'
  AND timestamp > NOW() - INTERVAL '1 hour'
GROUP BY name;
```

## Logging

### Structured Logs

**Table**: `production_logs`

**Fields**:
- `level`: debug, info, warn, error, fatal
- `message`: Log message
- `service`: Which service logged
- `trace_id`: Distributed trace ID
- `user_id`: User ID (if applicable)
- `fields`: Additional context (JSONB)

**Query Recent Errors**:
```sql
SELECT * FROM production_logs
WHERE level = 'error'
  AND timestamp > NOW() - INTERVAL '1 hour'
ORDER BY timestamp DESC;
```

**Query by Service**:
```sql
SELECT * FROM production_logs
WHERE service = 'router'
  AND timestamp > NOW() - INTERVAL '1 hour'
ORDER BY timestamp DESC;
```

### Log Levels

- **debug**: Development debugging
- **info**: Normal operations
- **warn**: Warning conditions
- **error**: Error conditions
- **fatal**: Critical failures

## Alerting

### Alert Thresholds

1. **Error Rate**
   - Threshold: > 5% for 5 minutes
   - Action: Check logs, investigate errors

2. **Response Latency**
   - Threshold: p95 > 5s for 5 minutes
   - Action: Check performance, scale if needed

3. **Circuit Breaker Trip**
   - Threshold: Any trip
   - Action: Check connector incidents, fix issue

4. **Health Check Failure**
   - Threshold: 2+ consecutive failures
   - Action: Check system status, investigate

5. **Database Connection Pool**
   - Threshold: > 90% utilization
   - Action: Scale database, optimize queries

### Setting Up Alerts

**Option 1: External Monitoring** (Recommended)
- Use UptimeRobot, Pingdom, etc.
- Monitor `/api/healthz`
- Set up email/SMS alerts

**Option 2: Internal Alerts**
- Use watchdog cron: `/api/cron/watchdog`
- Configure alert webhook
- Send to Slack, email, etc.

## Weekly Evaluation

### Weekly Metrics Report

Run weekly to track system health:

```sql
-- Wrong-mode rate (last 7 days)
SELECT 
  COUNT(*) FILTER (WHERE mode_mismatch = true) * 100.0 / COUNT(*) as wrong_mode_rate
FROM conversation_turns
WHERE created_at > NOW() - INTERVAL '7 days';

-- Execution language leaks
SELECT COUNT(*)
FROM conversation_turns
WHERE mode IN ('THINK', 'PREPARE')
  AND (response_content ILIKE '%I will send%' 
    OR response_content ILIKE '%I''ll send%'
    OR response_content ILIKE '%going to send%');

-- Unapproved executions (CRITICAL)
SELECT COUNT(*)
FROM executions
WHERE created_at > NOW() - INTERVAL '7 days'
  AND approval_required = true
  AND approved_at IS NULL;

-- Circuit breaker trips
SELECT COUNT(*)
FROM circuit_breakers
WHERE tripped = true
  AND tripped_at > NOW() - INTERVAL '7 days';

-- Error rate
SELECT 
  COUNT(*) FILTER (WHERE level = 'error') * 100.0 / COUNT(*) as error_rate
FROM production_logs
WHERE timestamp > NOW() - INTERVAL '7 days';
```

### Weekly Report Template

```
ExecuteOS - Week [X] Report

Metrics:
- Wrong-Mode Rate: X% (target: < 5%) ✅/❌
- Execution Language Leaks: X (target: 0) ✅/❌
- Unapproved Executions: X (target: 0) ✅/❌
- Circuit Breaker Trips: X (target: 0) ✅/❌
- Error Rate: X% (target: < 1%) ✅/❌
- Response Latency (p95): Xms (target: < 2s) ✅/❌

Key Findings:
- [Top 3 findings]

Actions Taken:
- [What was fixed]

Next Week:
- [Planned improvements]
```

## Dashboard Queries

### Incident Dashboard

**Top Failing Connectors** (last 24h):
```sql
SELECT 
  connector_id,
  COUNT(*) as incident_count
FROM connector_incidents
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY connector_id
ORDER BY incident_count DESC
LIMIT 10;
```

**Recent Incidents**:
```sql
SELECT * FROM connector_incidents
WHERE created_at > NOW() - INTERVAL '24 hours'
ORDER BY created_at DESC
LIMIT 50;
```

### Performance Dashboard

**Operation Latency** (last hour):
```sql
SELECT 
  name,
  AVG(value) as avg_duration,
  PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY value) as p95_duration,
  PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY value) as p99_duration
FROM production_metrics
WHERE name LIKE 'operation.%'
  AND timestamp > NOW() - INTERVAL '1 hour'
GROUP BY name
ORDER BY avg_duration DESC;
```

**Cache Hit Rate**:
```sql
SELECT 
  COUNT(*) FILTER (WHERE name = 'cache.hit') * 100.0 / 
  COUNT(*) FILTER (WHERE name LIKE 'cache.%') as hit_rate
FROM production_metrics
WHERE timestamp > NOW() - INTERVAL '1 hour';
```

## Incident Response

### When Alert Fires

1. **Check Health Endpoint**: `curl https://your-domain.com/api/healthz`
2. **Check Incident Dashboard**: `/dev/incidents`
3. **Check Logs**: Recent errors in `production_logs`
4. **Check Circuit Breakers**: Any tripped?
5. **Investigate**: Root cause analysis
6. **Fix**: Apply fix, verify
7. **Monitor**: Watch for recurrence

### Incident Severity

- **P0 (Critical)**: System down, data loss
- **P1 (High)**: Major feature broken
- **P2 (Medium)**: Minor feature broken
- **P3 (Low)**: Cosmetic issues

## Best Practices

1. **Monitor Key Metrics**: Error rate, latency, circuit breakers
2. **Set Up Alerts**: For critical thresholds
3. **Review Weekly**: Run weekly evaluation
4. **Document Incidents**: Track in incident log
5. **Update Runbook**: Based on learnings
6. **Test Alerts**: Verify alerts work
7. **Review Logs**: Regularly review error logs

## Tools

### Recommended Tools

- **Health Checks**: UptimeRobot, Pingdom
- **Logging**: Supabase logs, external logging service
- **Metrics**: Supabase metrics, custom dashboards
- **Alerts**: Slack, email, PagerDuty
- **Dashboards**: Custom (`/dev/incidents`, `/dev/perf`)

### Integration

- **Slack**: Send alerts to Slack channel
- **Email**: Send critical alerts via email
- **PagerDuty**: For on-call rotation
- **Status Page**: Public status page
