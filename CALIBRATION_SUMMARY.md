# Calibration Summary

## Current Calibration Status

### Router Thresholds ✅
- **EXECUTE mode**: 0.95 confidence (very strict)
- **THINK/PREPARE modes**: 0.90 confidence
- **General threshold**: 0.80 for any dimension
- **Ambiguous phrase detection**: Active

### Clarifier Quality ✅
- **Chip labels**: Human-friendly ("Just write it", "Write + send")
- **Question count**: Max 1 question
- **Chip count**: 2-6 options
- **Tone**: Conversational

### Plan Verifier Balance ✅
- **THINK/PREPARE protection**: Content generation always safe
- **Real execution blocking**: Blocks execution in THINK/PREPARE mode
- **Metrics tracking**: Active

### Memory Policy ✅
- **Safety guarantees**: Never triggers EXECUTE, never overrides user request
- **Domain-specific retrieval**: Active
- **Audit framework**: Ready

## Next Steps

1. **Run Evaluation**
   ```bash
   RUN_EVAL_TESTS=true npm test tests/evals/redteam-eval.test.ts
   ```

2. **Review Results**
   - Check `REDTEAM_EVAL_RESULTS.md` for metrics
   - Focus on false positives (target: < 1%)
   - Review clarification rate (target: 10-30%)

3. **Calibrate if Needed**
   - If false positives > 1%: Increase EXECUTE threshold
   - If clarification rate too high: Lower thresholds
   - If clarification rate too low: Add more patterns

4. **Run Gold Scenarios**
   - Test 10 end-to-end scenarios
   - Verify Intelligence Layer works in real usage
   - Document any issues

## Expected Performance

Based on calibration:
- **False Positives**: < 1% (near-zero)
- **Accuracy**: > 85%
- **Clarification Rate**: 10-30%
- **Pure Content Safety**: 100% (no execution)

---

**Status**: ✅ Calibrated and ready for evaluation
