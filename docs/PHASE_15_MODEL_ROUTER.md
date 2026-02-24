# PHASE 15 — MODEL ROUTER + COST INTELLIGENCE

## Overview

Dynamic model routing system that selects optimal LLM models based on task characteristics, user preferences, and budget constraints.

## Features

### Model Selection
- **Mode-based**: Different models for THINK, PREPARE, EXECUTE modes
- **Difficulty-aware**: Escalates to higher quality models for complex tasks
- **Preference-driven**: Respects user preferences (Fast, Balanced, Max Quality)
- **Budget-aware**: Automatically downgrades when budget exceeded

### Cost Tracking
- **Token telemetry**: Tracks input/output tokens per call
- **Cost calculation**: Real-time cost tracking in cents
- **Budget policies**: Strict ($10/day, $100/month), Moderate ($50/day, $500/month), Unlimited
- **Cost summaries**: Daily, weekly, monthly breakdowns

### Budget Management
- **Automatic downgrade**: Falls back to cheapest model when budget exceeded
- **Graceful degradation**: Never fails execution, always provides fallback
- **Policy enforcement**: Enforces budget caps per user

## Files

- `lib/executeos/model-router.ts` - Model selection logic
- `lib/executeos/cost-ledger.ts` - Cost tracking and budget management
- `supabase/migrations/042_cost_ledger.sql` - Database schema

## Integration

Integrated into `conversation-handler.ts`:
- Model selection before LLM calls
- Cost tracking after LLM calls
- Budget checking before model selection

## Dev Verification Checklist

- [ ] Run migration: `042_cost_ledger.sql`
- [ ] Test model selection for different modes
- [ ] Test budget exceeded scenario
- [ ] Verify cost tracking in database
- [ ] Test user preference changes
- [ ] Verify fallback to default model on failure
- [ ] Run tests: `npm test tests/model-router-cost.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/model-router-cost.test.ts
```

## Usage

```typescript
// Select model for a call
const model = await getModelForCall(
  'THINK',
  'general',
  'User message',
  routerOutput,
  userId
)

// Record usage after call
await recordModelUsage(
  userId,
  model,
  inputTokens,
  outputTokens,
  runId
)

// Check budget
const budgetStatus = await getBudgetStatus(userId)
if (budgetStatus.exceeded) {
  // Handle budget exceeded
}
```
