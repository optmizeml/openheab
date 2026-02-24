# Plan Verifier Tuning

## Balance Goal

Ensure plan verifier:
- ✅ Blocks invalid or unsafe plans
- ✅ Does NOT block safe THINK/PREPARE outputs

## Changes Made

### 1. THINK/PREPARE Mode Protection

**Before**: Plan verifier could block THINK/PREPARE plans unnecessarily

**After**: 
- Content generation capabilities are always safe for THINK/PREPARE
- Only blocks if plan tries to execute real actions in THINK/PREPARE mode
- Real execution capabilities (email.send, browser.submit, etc.) are blocked in THINK/PREPARE

### 2. Metrics Tracking

Added metrics to track:
- % plans rejected
- Reasons for rejection
- Error vs warning counts

Metrics stored in plan metadata for analysis.

## Rejection Rules

### Always Reject:
- Unknown capabilities
- Circular dependencies
- Real execution in THINK/PREPARE mode

### Warn But Allow:
- Risk level mismatches
- Missing idempotency keys
- Integration mismatches

### Never Reject:
- Content generation in THINK/PREPARE mode
- Safe simulation steps
- User-requested steps

## Top 10 Rejection Reasons (Expected)

1. Unknown capability (should be rare)
2. Real execution in THINK mode (safety)
3. Real execution in PREPARE mode (safety)
4. Circular dependencies (logic error)
5. Missing required inputs (needs clarification)
6. Risk level mismatch (warning)
7. Missing idempotency (warning)
8. Integration mismatch (warning)
9. Invalid step dependencies (logic error)
10. Domain-specific missing inputs (needs clarification)

## Calibration

Target metrics:
- **Rejection rate**: < 5% for THINK/PREPARE plans
- **Rejection rate**: < 10% for EXECUTE plans
- **False positives**: < 1% (safe plans incorrectly rejected)

## Testing

Run plan verifier on:
- 30 THINK mode prompts (should reject < 5%)
- 30 PREPARE mode prompts (should reject < 5%)
- 30 EXECUTE mode prompts (should reject < 10%)

---

**Status**: ✅ Balanced
