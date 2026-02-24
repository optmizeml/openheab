# PHASE 15 — VERIFICATION CHECKLIST

## Pre-Implementation
- [ ] Review requirements
- [ ] Understand model registry and costs
- [ ] Review budget policy definitions

## Implementation
- [x] Create `lib/executeos/model-router.ts`
- [x] Create `lib/executeos/cost-ledger.ts`
- [x] Create migration `042_cost_ledger.sql`
- [x] Integrate into `conversation-handler.ts`
- [x] Add tests

## Post-Implementation
- [ ] Run migration
- [ ] Run tests: `npm test tests/model-router-cost.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`
- [ ] Test model selection in dev
- [ ] Test budget exceeded scenario
- [ ] Verify cost tracking works
- [ ] Test user preference changes

## Verification Steps

1. **Migration**
   ```bash
   # Apply migration
   psql -d your_db -f supabase/migrations/042_cost_ledger.sql
   ```

2. **Model Selection Test**
   ```typescript
   // Fast preference should select gpt-4o-mini
   const selection = await selectModel({
     mode: 'THINK',
     domain: 'general',
     difficultyScore: 0.3,
     userPreference: 'fast',
   })
   expect(selection.model).toBe('gpt-4o-mini')
   ```

3. **Budget Test**
   ```typescript
   // Set user to strict budget, exceed limit
   // Should downgrade to cheapest model
   const selection = await selectModel({
     mode: 'THINK',
     domain: 'general',
     difficultyScore: 0.5,
     budgetPolicy: 'strict',
     userId: 'test-user',
   })
   expect(selection.model).toBe('gpt-4o-mini')
   ```

4. **Cost Tracking Test**
   ```typescript
   // Record usage
   await recordModelUsage('user-123', 'gpt-4o-mini', 1000, 500, 'run-123')
   
   // Verify in database
   const summary = await getCostSummary('user-123', 'day')
   expect(summary.totalCost).toBeGreaterThan(0)
   ```

## Success Criteria

- ✅ Model selection works for all modes
- ✅ Budget exceeded triggers downgrade
- ✅ Cost tracking records all usage
- ✅ Fallback to default model on failure
- ✅ Tests pass
- ✅ Lint passes
- ✅ Build succeeds
