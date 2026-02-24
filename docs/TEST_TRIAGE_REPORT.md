# Test Triage Report

**Generated:** 2026-02-05T16:55:02.522Z
**Total Tests:** 2095
**Passed:** 1578
**Failed:** 517
**Skipped:** 0

## Summary

This report groups test failures by error signature to identify root causes. Each signature represents a class of failures that can likely be fixed with a single infrastructure change.

## Top Failure Signatures (Top 30)



## Root Cause Distribution



## Most Common Failing Suites



## Next Steps

1. **PHASE 1**: Create canonical test harnesses (common-mocks, setup, factories)
2. **PHASE 2**: Fix top 5 failure signatures at the source
3. **PHASE 3**: Split tests into release-blocking vs legacy
4. **PHASE 4**: Fix E2E port conflict
5. **PHASE 5**: Achieve green test:release suite

## Notes

- This report is generated automatically from test results
- Run `npm run test:triage` to regenerate
- Focus on fixing root causes (A-H) rather than individual tests
