# Runbook

## Overview

This runbook provides step-by-step procedures for common operational tasks, incident response, and troubleshooting.

## Table of Contents

1. [Health Checks](#health-checks)
2. [Incident Response](#incident-response)
3. [Database Operations](#database-operations)
4. [Monitoring](#monitoring)
5. [Troubleshooting](#troubleshooting)

## Health Checks

### Check System Health

```bash
# Health check endpoint
curl https://your-domain.com/api/healthz

# Expected response
{
  "status": "ok",
  "timestamp": "2026-01-30T20:00:00Z",
  "checks": [...]
}
```

### Check Database Connection

```sql
-- In Supabase SQL Editor
SELECT NOW();
```

### Check API Endpoints

```bash
# Health check
curl https://your-domain.com/api/healthz

# System status (requires auth)
curl -H "Authorization: Bearer $TOKEN" https://your-domain.com/api/system/status
```

## Kill switch and rollback

### Global kill switch (stop all executions)

- **UI**: User clicks **Stop All** in the app; confirmation dialog then `POST /api/execution/global-kill`.
- **API**: `POST /api/execution/global-kill` (no body). Returns 200 and count of paused runs. All active runs are set to paused; no new steps execute.
- **Drill**: Start a goal from `/app`, click Stop All, confirm execution stops within a few seconds.

### Rollback (deploy)

- **Vercel**: Dashboard → Deployments → select previous deployment → Promote to Production.
- **CLI**: `vercel rollback` (if configured). Otherwise redeploy from last known-good commit and run `npm run launch:prod` again after fixing.

---

## Incident Response

### Incident Severity Levels

- **P0 (Critical)**: System down, data loss, security breach
- **P1 (High)**: Major feature broken, significant user impact
- **P2 (Medium)**: Minor feature broken, limited user impact
- **P3 (Low)**: Cosmetic issues, edge cases

### P0 Incident Response

1. **Assess Impact**
   - Check health endpoint
   - Check error logs
   - Check incident dashboard (`/dev/incidents`)

2. **Mitigate**
   - Rollback if recent deployment
   - Disable affected feature if possible
   - Scale resources if needed

3. **Communicate**
   - Update status page
   - Notify team
   - Post in user channels (if applicable)

4. **Investigate**
   - Check logs: `/dev/incidents`
   - Review recent changes
   - Check database status

5. **Resolve**
   - Apply fix
   - Verify fix works
   - Monitor for recurrence

### Circuit Breaker Tripped

**Symptoms**: Connector errors, fallback to browser

**Check**:
```sql
-- Check circuit breaker status
SELECT * FROM circuit_breakers WHERE tripped = true;

-- Check recent incidents
SELECT * FROM connector_incidents 
WHERE created_at > NOW() - INTERVAL '1 hour'
ORDER BY created_at DESC;
```

**Fix**:
1. Identify root cause (check incident logs)
2. Fix connector issue
3. Reset circuit breaker:
   ```sql
   UPDATE circuit_breakers 
   SET tripped = false, reset_at = NOW() 
   WHERE connector_id = 'connector-id';
   ```

### High Error Rate

**Symptoms**: Many errors in logs, user complaints

**Check**:
```sql
-- Error rate (last hour)
SELECT 
  COUNT(*) FILTER (WHERE level = 'error') * 100.0 / COUNT(*) as error_rate
FROM production_logs
WHERE created_at > NOW() - INTERVAL '1 hour';
```

**Fix**:
1. Identify error pattern (check logs)
2. Check for recent deployments
3. Check database connection
4. Check external API status (OpenAI, Stripe, etc.)
5. Rollback if needed

### Database Connection Issues

**Symptoms**: Health check fails, API errors

**Check**:
```bash
# Test connection
curl https://your-domain.com/api/healthz
```

**Fix**:
1. Check Supabase dashboard status
2. Verify `SUPABASE_SERVICE_ROLE_KEY` is correct
3. Check network connectivity
4. Check RLS policies (should be enabled)
5. Restart application if needed

## Database Operations

### Backup Database

**Supabase Dashboard**:
1. Go to Settings → Database
2. Click "Backup" or use point-in-time recovery

**Manual Backup**:
```bash
# Export schema
pg_dump -h db.xxx.supabase.co -U postgres -d postgres --schema-only > schema.sql

# Export data (specific tables)
pg_dump -h db.xxx.supabase.co -U postgres -d postgres -t goals -t execution_runs > data.sql
```

### Restore Database

**From Backup**:
```bash
# Restore schema
psql -h db.xxx.supabase.co -U postgres -d postgres < schema.sql

# Restore data
psql -h db.xxx.supabase.co -U postgres -d postgres < data.sql
```

### Clean Up Old Data

```sql
-- Clean up old logs (older than 30 days)
DELETE FROM production_logs 
WHERE created_at < NOW() - INTERVAL '30 days';

-- Clean up old idempotency keys (older than 24 hours)
DELETE FROM idempotency_keys 
WHERE created_at < NOW() - INTERVAL '24 hours';

-- Clean up expired locks
DELETE FROM execution_locks 
WHERE expires_at < NOW();
```

### Check Database Size

```sql
-- Database size
SELECT pg_size_pretty(pg_database_size('postgres'));

-- Table sizes
SELECT 
  schemaname,
  tablename,
  pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
```

## Monitoring

### Key Metrics to Monitor

1. **Error Rate**
   - Target: < 1%
   - Alert if: > 5% for 5 minutes

2. **Response Latency**
   - Target: p95 < 2s
   - Alert if: p95 > 5s for 5 minutes

3. **Circuit Breaker Trips**
   - Target: 0
   - Alert if: Any trip

4. **Database Connection Pool**
   - Target: < 80% utilization
   - Alert if: > 90% utilization

5. **Health Check Status**
   - Target: Always "ok"
   - Alert if: "fail" for 2+ consecutive checks

### Weekly Metrics Report

Run weekly evaluation:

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

-- Unapproved executions
SELECT COUNT(*)
FROM executions
WHERE created_at > NOW() - INTERVAL '7 days'
  AND approval_required = true
  AND approved_at IS NULL;
```

### Dashboard Queries

**Incident Dashboard** (`/dev/incidents`):
- Top failing connectors (last 24h)
- Last 50 incidents with stack traces
- Circuit breaker status

**Performance Dashboard** (`/dev/perf`):
- Operation latency (p50, p95, p99)
- Cache hit rate
- Model call counts
- Error rates by operation

## Troubleshooting

### API Route Returns 500

1. **Check logs**: Look for error stack traces
2. **Check health endpoint**: Verify database connection
3. **Check recent changes**: Any recent deployments?
4. **Check environment variables**: All required vars set?
5. **Check rate limits**: User hitting rate limits?

### Execution Not Working

1. **Check plan limits**: User at cap?
   ```sql
   SELECT * FROM user_plans WHERE user_id = 'user-id';
   SELECT * FROM daily_execution_counts WHERE user_id = 'user-id';
   ```

2. **Check connector status**: Circuit breaker tripped?
   ```sql
   SELECT * FROM circuit_breakers WHERE connector_id = 'connector-id';
   ```

3. **Check approval status**: Waiting for approval?
   ```sql
   SELECT * FROM action_approvals WHERE user_id = 'user-id' AND approved IS NULL;
   ```

4. **Check STOP ALL**: User paused execution?
   ```sql
   SELECT * FROM goals WHERE user_id = 'user-id' AND status = 'paused';
   ```

### Stripe Webhook Not Working

1. **Check webhook endpoint**: `https://your-domain.com/api/stripe/webhook`
2. **Verify webhook secret**: `STRIPE_WEBHOOK_SECRET` matches Stripe dashboard
3. **Check webhook logs**: Stripe dashboard → Webhooks → Logs
4. **Check idempotency**: Verify `stripe_events` table for duplicate events

### OAuth Not Working

1. **Check redirect URI**: Must match exactly in OAuth provider
2. **Check client ID/secret**: Verify in environment variables
3. **Check callback endpoint**: `/api/auth/google/callback` or `/api/auth/slack/callback`
4. **Check OAuth connections table**:
   ```sql
   SELECT * FROM oauth_connections WHERE user_id = 'user-id';
   ```

### Performance Degradation

1. **Check database queries**: Slow queries?
   ```sql
   SELECT * FROM pg_stat_statements 
   ORDER BY total_time DESC LIMIT 10;
   ```

2. **Check cache hit rate**: Low cache hits?
   - Review caching strategy
   - Check Redis (if using)

3. **Check external API latency**: OpenAI, Stripe, etc.
   - Check status pages
   - Review API response times

4. **Check resource utilization**: CPU, memory, database connections

## Emergency Procedures

### System Down

1. **Check health endpoint**: `curl https://your-domain.com/api/healthz`
2. **Check deployment platform**: Vercel/Railway status
3. **Check Supabase**: Dashboard status
4. **Rollback**: Revert to last known good version
5. **Notify**: Update status page, notify team

### Data Loss

1. **Stop all writes**: Disable affected features
2. **Assess damage**: What data was lost?
3. **Restore from backup**: Use point-in-time recovery
4. **Verify restore**: Check data integrity
5. **Investigate**: Root cause analysis

### Security Incident

1. **Contain**: Disable affected features/users
2. **Assess**: What was compromised?
3. **Notify**: Security team, users (if needed)
4. **Fix**: Patch vulnerability
5. **Audit**: Review logs, access patterns

## Maintenance Windows

### Weekly Maintenance

- Review error logs
- Check database size
- Clean up old data
- Review performance metrics
- Update dependencies (if needed)

### Monthly Maintenance

- Review security logs
- Audit user access
- Review and optimize database queries
- Update documentation
- Review and update runbook

## Contact Information

- **On-Call**: [Your on-call rotation]
- **Slack**: #executeos-alerts
- **Email**: alerts@executeos.com
- **Status Page**: https://status.executeos.com
