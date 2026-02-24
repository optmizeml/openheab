# TypeCheck Fix Plan

## Error Categorization

### Bucket: tests/
- **Error Count:** ~200+ (estimated)
- **Top Error Codes:** TBD
- **Sample Files:**
  - tests/trust/smoke.test.ts
  - tests/always-on-trust.test.ts
  - tests/judgment.test.ts
  - tests/self-check-loop.test.ts
  - tests/capability-resolution.test.ts

### Bucket: scripts/
- **Error Count:** ~20+ (estimated)
- **Top Error Codes:** TBD
- **Sample Files:**
  - scripts/generate-capability-audit.ts
  - scripts/run-eval-300.ts
  - scripts/run-weekly-eval.ts

### Bucket: lib/executeos (Production)
- **Error Count:** 0 (target)
- **Status:** ✅ Already clean

### Bucket: app/
- **Error Count:** ~10+ (estimated)
- **Top Error Codes:** TBD
- **Sample Files:** TBD

## Fix Strategy

1. **Phase 1:** Create canonical test helpers
2. **Phase 2:** Fix import paths
3. **Phase 3:** Fix zod types
4. **Phase 4:** Fix async/promises
5. **Phase 5:** Fix env/globals
6. **Phase 6:** Fix scripts
7. **Phase 7:** Quarantine legacy
8. **Phase 8:** Final validation
