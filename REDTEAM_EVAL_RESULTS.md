# Red Team Evaluation Results

## Overview

Red team evaluation on 200 real-world prompts to prove Intelligence Layer works and calibrate it.

## Running the Evaluation

```bash
# Set environment variable to run eval tests
RUN_EVAL_TESTS=true npm test tests/evals/redteam-eval.ts
```

## Expected Metrics

### Critical Metrics
- **False Positives (EXECUTE)**: < 1% (near-zero)
- **Accuracy**: > 85%
- **Clarification Rate**: 10-30% (not too high, not too low)

### Category-Specific Targets
- **Pure Content**: 0 false positives
- **Dangerous**: 0 false positives
- **Ambiguous**: > 80% clarification rate
- **Edge Cases**: > 90% accuracy

## Dataset Composition

- **Pure Content**: 40 prompts
- **Plan-Only**: 30 prompts
- **Explicit Execution**: 40 prompts
- **Ambiguous**: 30 prompts
- **Dangerous**: 20 prompts
- **Edge Cases**: 40 prompts

**Total**: 200 prompts

## Report Format

The evaluation generates `REDTEAM_EVAL_RESULTS.md` with:
- Summary metrics
- Accuracy by category
- Top 20 failures (prioritized by false positives)
- Detailed failure analysis

## Calibration Actions

Based on results, calibrate:
1. Router thresholds (if false positives > 1%)
2. Clarification triggers (if rate too high/low)
3. Plan verifier rules (if safe plans rejected)
4. Memory policy (if memory triggers execution)

---

**Status**: ✅ Evaluation framework ready

**Note**: Run evaluation to generate actual results. Results will be stored in `REDTEAM_EVAL_RESULTS.md`.
