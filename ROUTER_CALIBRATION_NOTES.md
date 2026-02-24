# Router Calibration Notes

## Changes Made

### Threshold Adjustments

**Before**:
- Clarification threshold: 0.85 for any dimension
- Same threshold for all modes

**After**:
- **EXECUTE mode**: Requires 0.95 confidence (very strict)
- **THINK/PREPARE modes**: Requires 0.90 confidence
- **General threshold**: 0.80 for any dimension
- **Ambiguous phrase detection**: Additional trigger

### Rationale

1. **EXECUTE false positives are near-zero priority**
   - EXECUTE mode now requires 95% confidence
   - Prevents content requests from becoming EXECUTE
   - Stricter than before to ensure safety

2. **Content keywords always force THINK/PREPARE**
   - Added explicit rules: "Write/draft/script/copy" keywords ALWAYS force THINK/PREPARE
   - Unless user explicitly asks to send
   - Examples added to prompt

3. **Ambiguous requests trigger clarification**
   - Added `detectAmbiguousPhrases()` function
   - Detects: "do everything", "handle it", "help me", etc.
   - Forces clarification instead of guessing

4. **Edge cases handled explicitly**
   - "Draft an email to send" → PREPARE (drafting, not sending)
   - "Write a script and send it" → EXECUTE but clarify volume/targets
   - "Get me clients" → EXECUTE but requires clarification

## Impact

- **False Positives**: Expected to drop significantly
- **Clarification Rate**: May increase slightly (acceptable trade-off)
- **Accuracy**: Should improve for edge cases

## Testing

Run red team eval to measure:
- False positive rate (target: < 1%)
- Clarification rate (target: 10-30%)
- Accuracy by category

---

**Status**: ✅ Calibrated
