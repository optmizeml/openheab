# Evaluation Run Instructions

## Prerequisites

1. **Environment Setup**
   ```bash
   # Ensure OPENAI_API_KEY is set
   export OPENAI_API_KEY="your-key-here"
   # Or add to .env.local:
   echo "OPENAI_API_KEY=your-key-here" >> .env.local
   ```

2. **Dataset Verification**
   ```bash
   # Verify dataset is loaded (200 prompts)
   node -e "const data = require('./tests/evals/redteam_200.json'); console.log('Dataset:', data.length, 'prompts')"
   ```

## Running the Evaluation

### Full Evaluation (200 prompts, ~5 minutes, ~$0.50-1.00 in API costs)

```bash
RUN_EVAL_TESTS=true npm test tests/evals/redteam-eval.test.ts
```

This will:
- Route all 200 prompts through the Intelligence Layer
- Generate `REDTEAM_EVAL_RESULTS.md` with metrics
- Take ~5 minutes (200 API calls)
- Cost ~$0.50-1.00 (using gpt-4o-mini)

### Quick Test (Verify Setup)

```bash
# Run non-API tests first
npm test tests/evals/redteam-eval.test.ts -- --reporter=verbose
```

This verifies:
- Dataset is loaded (200 prompts)
- All categories are covered
- Test setup is correct

## Expected Results

After running the full evaluation, `REDTEAM_EVAL_RESULTS.md` will contain:

### Summary Metrics
- Total prompts: 200
- Passed/Failed counts
- Accuracy percentage
- False positives (target: < 1%)
- False negatives
- Clarification rate (target: 10-30%)

### Category Metrics
- Accuracy by category
- False positives by category
- False negatives by category

### Top 20 Failures
- Prioritized by false positives (most critical)
- Expected vs actual for each failure
- Detailed failure reasons

## Calibration Actions

Based on results:

### If False Positives > 1%
- Increase EXECUTE mode confidence threshold (currently 0.95)
- Add more explicit rules to router prompt
- Review ambiguous phrase detection

### If Clarification Rate Too High (> 40%)
- Lower clarification thresholds
- Review ambiguous phrase patterns
- Check if too many safe prompts trigger clarification

### If Clarification Rate Too Low (< 10%)
- Increase clarification thresholds
- Add more ambiguous patterns
- Review edge cases

### If Safe Plans Rejected
- Review plan verifier rules
- Check THINK/PREPARE mode protection
- Review capability validation logic

## Running Gold Scenarios

After evaluation, run the 10 gold scenarios:

```bash
# Via /dev/qa (if available)
# Or via Playwright:
npm run test:e2e tests/gold-scenarios.spec.ts
```

---

**Note**: Full evaluation requires OpenAI API access and will incur costs. Consider running a subset first to verify setup.
