# Monitoring & Recovery Guide

## System Health Checks

### 1. Daily Health Checks

#### Database Health
```sql
-- Check for stuck locks (locks older than 1 hour)
SELECT * FROM execution_locks 
WHERE expires_at > NOW() 
  AND acquired_at < NOW() - INTERVAL '1 hour';

-- Check orchestrator run status
SELECT status, COUNT(*) 
FROM orchestrator_runs 
WHERE started_at > NOW() - INTERVAL '24 hours'
GROUP BY status;

-- Check action distribution
SELECT status, COUNT(*) 
FROM agent_actions 
WHERE created_at > NOW() - INTERVAL '24 hours'
GROUP BY status;
```

#### Integration Health
- Navigate to `/settings` → System Status
- Verify all integrations show "✓ Connected"
- Check last sync times (should be recent)
- Verify no error messages in Last Error section

#### API Health
- Check orchestrator runs: `GET /api/system/status`
- Verify last run was within expected time (depends on cron schedule)
- Check for failed runs: `status = 'failed'` in `orchestrator_runs`

### 2. Key Metrics to Monitor

#### Orchestrator Metrics
- **Success Rate**: `completed / total runs` (should be > 95%)
- **Average Actions Per Run**: `actions_created / runs`
- **Budget Exceeded Rate**: `exceeded_budget runs / total runs` (should be < 5%)
- **Error Rate**: `failed runs / total runs` (should be < 1%)

#### Action Metrics
- **Execution Rate**: `executed / total actions` (target: > 70% for high-confidence actions)
- **Needs User Rate**: `needs_user / total actions` (should be < 30%)
- **Override Rate**: `overridden actions / total actions` (learning indicator)

#### Integration Metrics
- **Gmail Sync Success**: Check last successful sync in System Status
- **Calendar Sync Success**: Check last successful sync in System Status
- **Slack Sync Success**: Check last successful sync in System Status
- **Token Expiration**: Monitor `token_expires_at` in `oauth_connections`

## Common Failures & Recovery

### 1. Orchestrator Fails to Run

**Symptoms:**
- No recent orchestrator runs in System Status
- Actions not being created
- Lock showing as "already running" permanently

**Diagnosis:**
```sql
-- Check for stuck locks
SELECT * FROM execution_locks 
WHERE lock_type = 'orchestrator' 
  AND expires_at > NOW();

-- Check last orchestrator run
SELECT * FROM orchestrator_runs 
ORDER BY started_at DESC 
LIMIT 1;
```

**Recovery:**
1. Clean up stuck locks:
```sql
DELETE FROM execution_locks 
WHERE lock_type = 'orchestrator' 
  AND expires_at < NOW() - INTERVAL '1 hour';
```

2. Manually trigger orchestrator: `POST /api/orchestrator/run`

3. Check logs for error details

### 2. OAuth Token Refresh Failures

**Symptoms:**
- "Authentication failed" errors in API responses
- `requiresReconnect: true` in API responses
- Integration shows "✗ Disconnected" in System Status

**Diagnosis:**
```sql
-- Check token expiration
SELECT provider, email, token_expires_at 
FROM oauth_connections 
WHERE user_id = '<user-id>';
```

**Recovery:**
1. User should reconnect integration via `/settings`
2. If automatic, check token refresh logic in `lib/google/oauth.ts`
3. Verify OAuth client credentials are correct
4. Check Google/Slack OAuth app settings for redirect URIs

### 3. Duplicate Actions Being Created

**Symptoms:**
- Same action appears multiple times in `/activity`
- Multiple emails sent for same message
- Database unique constraint violations

**Diagnosis:**
```sql
-- Find duplicate dedupe_keys
SELECT user_id, dedupe_key, COUNT(*) 
FROM agent_actions 
WHERE dedupe_key IS NOT NULL
GROUP BY user_id, dedupe_key 
HAVING COUNT(*) > 1;
```

**Recovery:**
1. Verify unique index exists:
```sql
SELECT indexname FROM pg_indexes 
WHERE tablename = 'agent_actions' 
  AND indexdef LIKE '%dedupe_key%';
```

2. If missing, create index:
```sql
CREATE UNIQUE INDEX idx_agent_actions_dedupe 
  ON agent_actions(user_id, dedupe_key) 
  WHERE dedupe_key IS NOT NULL;
```

3. Clean up duplicates (if any):
```sql
-- Keep first, delete rest (use with caution)
DELETE FROM agent_actions a1
USING agent_actions a2
WHERE a1.user_id = a2.user_id
  AND a1.dedupe_key = a2.dedupe_key
  AND a1.id > a2.id;
```

### 4. Rate Limit Errors

**Symptoms:**
- 429 errors from Google/Slack APIs
- Retry attempts in logs
- Actions stuck in "running" status

**Diagnosis:**
- Check `provider_errors` in `orchestrator_runs` for rate limit errors
- Check logs for retry attempts

**Recovery:**
1. System automatically retries with exponential backoff
2. If persistent, reduce `max_sends_per_run` in orchestrator options
3. Implement rate limit caching if needed
4. Check Google/Slack API quotas in respective dashboards

### 5. Budget Exceeded Errors

**Symptoms:**
- `exceededBudget: true` in orchestrator results
- Many actions in "needs_user" status with "Execution budget exceeded" message

**Diagnosis:**
```sql
-- Check recent budget exceeded runs
SELECT * FROM orchestrator_runs 
WHERE status = 'exceeded_budget' 
ORDER BY started_at DESC 
LIMIT 10;
```

**Recovery:**
1. Increase `max_actions_per_run` and `max_sends_per_run` if appropriate
2. Process queued actions manually or wait for next run
3. Consider splitting orchestrator runs (messages vs calendar vs tasks)

### 6. Confidence Score Issues

**Symptoms:**
- Too many actions in "needs_user" (low confidence)
- Actions that should auto-execute require approval

**Diagnosis:**
```sql
-- Check confidence score distribution
SELECT 
  CASE 
    WHEN confidence_score >= 0.8 THEN 'high'
    WHEN confidence_score >= 0.5 THEN 'medium'
    ELSE 'low'
  END as confidence_level,
  COUNT(*)
FROM agent_actions 
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY confidence_level;
```

**Recovery:**
1. Review user feedback (overrides) - system learns from corrections
2. Adjust confidence calculation if needed (in `lib/policy/confidence.ts`)
3. Check if risk reason codes are too restrictive
4. Verify historical feedback is being used correctly

### 7. Database Performance Issues

**Symptoms:**
- Slow query performance
- Timeout errors
- High database CPU/memory usage

**Diagnosis:**
- Check Supabase dashboard for query performance
- Look for slow queries in logs
- Check index usage

**Recovery:**
1. Verify all indexes exist (see migration files)
2. Analyze slow queries:
```sql
-- Enable query logging if not already enabled
-- Check Supabase dashboard for slow queries
```

3. Add missing indexes if needed
4. Consider partitioning `agent_actions` table by date if very large

## Alert Thresholds

Set up alerts for:

1. **Orchestrator Failure Rate > 5%** (last 1 hour)
2. **No orchestrator runs in 24 hours** (if cron is enabled)
3. **Token expiration within 7 days** (reminder to refresh)
4. **Error rate > 5%** (last 1 hour)
5. **Database connection failures**
6. **API response time > 5 seconds** (p95)
7. **Budget exceeded > 10% of runs** (last 24 hours)

## Maintenance Tasks

### Weekly
- Review orchestrator run summaries
- Check for stuck locks
- Review error logs
- Verify OAuth token expiration dates

### Monthly
- Archive old `orchestrator_runs` data (if > 90 days)
- Review and adjust confidence thresholds if needed
- Check database size and consider cleanup
- Review user feedback and system learning effectiveness

### Quarterly
- Review and update risk reason code keywords
- Audit OAuth scopes and permissions
- Review execution budget limits
- Performance testing and optimization
