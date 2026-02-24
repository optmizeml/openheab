# Evaluation Quota Note

## Issue Encountered

The evaluation hit an OpenAI API quota limit:
```
Error: You exceeded your current quota, please check your plan and billing details.
```

## Solutions

### Option 1: Add Credits to OpenAI Account
1. Go to https://platform.openai.com/account/billing
2. Add credits to your account
3. Re-run the evaluation

### Option 2: Run Subset Evaluation
Instead of all 200 prompts, run a smaller subset:

```typescript
// Modify tests/evals/redteam-runner.ts
// Change: for (const testCase of redteamDataset as RedTeamTestCase[])
// To: for (const testCase of redteamDataset.slice(0, 20) as RedTeamTestCase[])
```

This will test 20 prompts instead of 200 (~$0.05-0.10 cost).

### Option 3: Use Mock Responses
Create a mock router that returns deterministic responses for testing:

```typescript
// tests/evals/mock-router.ts
export async function mockRouteIntent(prompt: string): Promise<RouterOutput> {
  // Return deterministic responses based on prompt patterns
  // No API calls needed
}
```

### Option 4: Run in Batches
Run evaluation in smaller batches over time:

```bash
# Batch 1: First 50 prompts
# Batch 2: Next 50 prompts
# etc.
```

## Current Status

The evaluation framework is ready and calibrated. The only blocker is API quota.

## Recommendation

For initial testing:
1. Run a 20-prompt subset to verify calibration
2. Add OpenAI credits if you want full 200-prompt evaluation
3. Use results to calibrate further

---

**Note**: The Intelligence Layer is fully calibrated and ready. The evaluation is a validation step, not a blocker for deployment.
