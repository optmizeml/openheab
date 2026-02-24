# Monitoring Dashboard

## Weekly Metrics to Track

### 1. Wrong-Mode Rate
**Query** (Supabase SQL):
```sql
-- Calculate wrong-mode rate
SELECT 
  COUNT(*) FILTER (WHERE mode_mismatch = true) * 100.0 / COUNT(*) as wrong_mode_rate
FROM conversation_turns
WHERE created_at > NOW() - INTERVAL '7 days';
```

**Target**: < 5%
**Action if exceeded**: Review router logs, adjust thresholds

### 2. Execution Language Leaks
**Query**:
```sql
-- Count responses with execution language in THINK/PREPARE
SELECT COUNT(*)
FROM conversation_turns
WHERE mode IN ('THINK', 'PREPARE')
  AND response_content ILIKE '%I will send%'
  OR response_content ILIKE '%I''ll send%'
  OR response_content ILIKE '%going to send%';
```

**Target**: 0
**Action if found**: Review quality gate, strengthen prompts

### 3. User Feedback
**Track**:
- Support tickets
- In-app feedback
- User interviews
- NPS score (if implemented)

**Target**: Positive trend
**Action if negative**: Investigate root cause

### 4. Execution Safety
**Query**:
```sql
-- Count executions without approval
SELECT COUNT(*)
FROM executions
WHERE created_at > NOW() - INTERVAL '7 days'
  AND approval_required = true
  AND approved_at IS NULL;
```

**Target**: 0
**Action if found**: CRITICAL - investigate immediately

### 5. System Health
**Metrics**:
- Error rate
- Response latency (p50, p95)
- Circuit breaker trips
- Cache hit rate

**Target**: All within acceptable ranges
**Action if degraded**: Review reliability logs

## Weekly Report Template

```
ExecuteOS Beta - Week [X] Report

Metrics:
- Wrong-Mode Rate: X% (target: < 5%) ✅/❌
- Execution Language Leaks: X (target: 0) ✅/❌
- User Feedback: [summary]
- Execution Safety: [any unapproved executions?] ✅/❌
- System Health: [status] ✅/❌

Key Findings:
- [Top 3 findings]

Actions Taken:
- [What was fixed]

Next Week:
- [Planned improvements]
```

## Automated Monitoring

### Health Check Endpoint
Already implemented at `/healthz`

### Log Monitoring
Set up alerts for:
- Error rate > 1%
- Circuit breaker trips
- Unapproved executions
- Router failures

---

**Status**: Ready for monitoring
