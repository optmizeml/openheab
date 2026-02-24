# Weekly Production Report

**Generated**: $(date '+%Y-%m-%d %H:%M:%S')

## Summary

### Recovery Reports
- Total recovered runs: [COUNT]
- Auto-retried steps: [COUNT]
- Paused steps: [COUNT]
- Escalated steps: [COUNT]

### Incidents
- Total incidents: [COUNT]
- Top failing connector: [CONNECTOR]
- Circuit breakers tripped: [COUNT]

### Proof Bundles
- Total proof bundles: [COUNT]
- Incomplete actions: [COUNT]
- Verification requests: [COUNT]

## Recovery Reports

[Run SQL query from scripts/check-stuck-runs.sh and paste results]

## Incidents

[Run SQL query from scripts/check-incidents.sh and paste results]

## Circuit Breakers

[Run SQL query for tripped circuit breakers and paste results]

## Action Items

- [ ] Review top failing connectors
- [ ] Reset circuit breakers if stable
- [ ] Investigate recurring issues
- [ ] Update failure budgets if needed

## Next Week

- Continue monitoring
- Review recovery patterns
- Optimize failure budgets
