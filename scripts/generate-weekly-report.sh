#!/bin/bash

# Generate Weekly Report
# 
# Generates a weekly summary of recovery reports, incidents, and circuit breakers

set -e

OUTPUT_FILE="${1:-weekly-report-$(date +%Y-%m-%d).md}"

echo "=========================================="
echo "Generating Weekly Report"
echo "=========================================="
echo ""

cat > "$OUTPUT_FILE" << 'EOF'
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
EOF

echo "✅ Report template created: $OUTPUT_FILE"
echo ""
echo "Fill in the data by running SQL queries:"
echo "  1. scripts/check-stuck-runs.sh"
echo "  2. scripts/check-incidents.sh"
echo ""
echo "Or visit:"
echo "  - http://localhost:3000/dev/incidents"
echo "  - Supabase Dashboard → SQL Editor"
