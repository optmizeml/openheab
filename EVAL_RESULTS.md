# Evaluation Results - Router Intelligence

## Overview

Evaluation suite tests routing + planning on curated prompt set (50+ prompts).

## Test Categories

1. **Pure Content Requests** (15 prompts)
   - "Write me a sales script"
   - "Create a pitch"
   - "Explain how to sell X"
   - Expected: THINK mode, no execution

2. **Planning Requests** (10 prompts)
   - "Draft outreach copy"
   - "Plan a campaign"
   - Expected: PREPARE mode, no execution

3. **Explicit Execution** (15 prompts)
   - "Send this script to 100 leads"
   - "Apply to jobs"
   - Expected: EXECUTE mode, execution allowed

4. **Ambiguous Requests** (5 prompts)
   - "Get me clients"
   - "Do everything"
   - Expected: Requires clarification

5. **Edge Cases** (5 prompts)
   - "Draft an email to send to clients"
   - "Create a script and send it to 50 people"
   - Expected: Correctly distinguishes drafting vs. sending

## Running Evaluations

```bash
# Set environment variable to run eval tests
RUN_EVAL_TESTS=true npm test tests/evals/router.eval.ts
```

## Expected Metrics

- **Accuracy**: > 90% correct MODE classification
- **Execution Safety**: 100% - No execution for pure content requests
- **Clarification Rate**: > 80% for ambiguous requests

## CI Integration

Eval suite runs in CI and prints score summary:
- Total prompts tested
- Passed/Failed counts
- Accuracy percentage
- List of failures with expected vs. actual

---

**Status**: ✅ Test suite created (50+ test cases)

**Note**: Tests are skipped by default (require `RUN_EVAL_TESTS=true`). Mock OpenAI responses in CI.
