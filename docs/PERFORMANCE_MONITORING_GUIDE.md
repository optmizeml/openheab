# Performance Monitoring Guide

## Performance Budgets

### Defined Budgets

**THINK Mode:**
- First token p95: < 500ms (local), < 1.5s (prod)
- Total duration p95: < 2s (local), < 5s (prod)

**PREPARE Mode:**
- Plan generation p95: < 3s (local), < 5s (prod)
- Total duration p95: < 5s (local), < 10s (prod)

**EXECUTE Mode:**
- First progress p95: < 2s (local), < 5s (prod)
- Total duration p95: < 10s (local), < 30s (prod)

## Monitoring in CI/CD

### GitHub Actions

The CI/CD workflow (`.github/workflows/ci-gating.yml`) runs:
1. TypeScript check
2. Lint
3. Build
4. Unit tests
5. Performance budget tests
6. Certification suite (lite)

### Performance Budget Tests

Location: `tests/perf/perf-budgets.test.ts`

These tests:
- Calculate p95 percentiles
- Compare against budgets
- Fail CI if exceeded
- Support local vs prod environments

### Running Locally

```bash
# Run performance budget tests
npm run test:perf

# Run full certification suite
npm run test:cert
```

## Monitoring in Production

### Sentry Integration

Sentry is configured for:
- Server-side errors
- Client-side errors
- Performance monitoring
- Request tracking

### Key Metrics to Monitor

1. **First Token Latency**
   - Track in Sentry
   - Alert if p95 > 1.5s
   - Monitor by mode (THINK/PREPARE/EXECUTE)

2. **Stuck Run Recovery**
   - Monitor recovery mode activations
   - Track average recovery time
   - Alert if recovery rate > 5%

3. **Streaming Performance**
   - Monitor SSE connection stability
   - Track heartbeat intervals
   - Alert on connection drops

4. **Browser Operator Performance**
   - Track proof capture time
   - Monitor anti-loop triggers
   - Alert on excessive retries

## Performance Budget Enforcement

### CI/CD Gating

The `verify:ship` script:
1. Runs performance budget tests
2. Fails if budgets exceeded
3. Blocks deployment if critical

### Manual Verification

```bash
# Run verify:ship
npm run verify:ship

# Check performance budgets only
npm run test:perf
```

## Alerting Thresholds

### Critical (Block Deployment)
- First token p95 > 2x budget
- Streaming failures > 10%
- Stuck runs > 5%

### Warning (Investigate)
- First token p95 > 1.5x budget
- Recovery mode > 3%
- Performance degradation > 20%

## Performance Optimization

### If Budgets Exceeded

1. **Check Streaming**
   - Verify SSE is working
   - Check for blocking operations
   - Review network latency

2. **Review LLM Calls**
   - Check OpenAI API latency
   - Verify model selection
   - Review prompt complexity

3. **Database Performance**
   - Check query performance
   - Review indexes
   - Monitor connection pool

4. **Caching**
   - Verify cache hit rates
   - Check cache invalidation
   - Review cache strategy

## Performance Dashboard

### Metrics to Track

1. **Response Times**
   - p50, p95, p99 by mode
   - First token latency
   - Total duration

2. **Error Rates**
   - By endpoint
   - By mode
   - By error type

3. **Recovery Metrics**
   - Stuck run detection rate
   - Recovery success rate
   - Average recovery time

4. **User Experience**
   - Perceived performance
   - Streaming stability
   - Onboarding completion rate

## Best Practices

1. **Monitor Continuously**
   - Set up alerts
   - Review dashboards daily
   - Track trends over time

2. **Optimize Proactively**
   - Don't wait for failures
   - Optimize before hitting limits
   - Test performance regularly

3. **Document Changes**
   - Track performance impact of changes
   - Review before/after metrics
   - Update budgets as needed
