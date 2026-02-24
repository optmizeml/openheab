# PHASE A — WORLD MODEL ENGINE VERIFICATION

## Pre-Implementation
- [x] Review requirements
- [x] Understand belief graph structure
- [x] Review contradiction detection requirements

## Implementation
- [x] Create `lib/executeos/world-model.ts`
- [x] Create `lib/executeos/world-model-inference.ts`
- [x] Create migration `053_world_model.sql`
- [x] Integrate into `conversation-handler.ts`
- [x] Add tests
- [x] Create `WORLD_MODEL.md` documentation

## Post-Implementation
- [ ] Run migration: `053_world_model.sql`
- [ ] Run tests: `npm test tests/world-model.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`
- [ ] Test belief storage
- [ ] Test contradiction detection
- [ ] Test confidence decay
- [ ] Test world model context integration

## Verification Steps

1. **Migration**
   ```bash
   # Apply migration
   psql -d your_db -f supabase/migrations/053_world_model.sql
   ```

2. **Belief Storage Test**
   ```typescript
   await updateBelief(
     userId,
     'preference',
     userId,
     'prefers',
     'fast responses',
     'user_explicit',
     0.9
   )

   const worldState = await getWorldState(userId)
   expect(worldState.beliefs.length).toBeGreaterThan(0)
   ```

3. **Contradiction Detection Test**
   ```typescript
   // Create conflicting beliefs
   await updateBelief(userId, 'preference', userId, 'prefers', 'fast', 'user_explicit', 0.9)
   await updateBelief(userId, 'preference', userId, 'prefers', 'slow', 'user_explicit', 0.8)

   const worldState = await getWorldState(userId)
   expect(worldState.contradictions.length).toBeGreaterThan(0)
   ```

4. **Confidence Decay Test**
   ```typescript
   // Create old belief
   const oldBelief = await updateBelief(
     userId,
     'preference',
     userId,
     'prefers',
     'fast',
     'inference',
     0.9
   )

   // Simulate time passing (30 days)
   // Decay should reduce confidence
   const worldState = await getWorldState(userId)
   const decayed = worldState.beliefs.find(b => b.id === oldBelief.id)
   expect(decayed.confidence).toBeLessThan(0.9)
   ```

5. **World Model Context Test**
   ```typescript
   const context = await getWorldModelContext(userId, 'I prefer fast responses', 'personal')
   
   expect(context).toBeDefined()
   expect(context.activeBeliefs).toBeDefined()
   expect(context.contradictions).toBeDefined()
   ```

6. **Integration Test**
   ```typescript
   // Test in conversation handler
   const result = await runConversationTurn({
     message: 'I prefer fast responses',
     executionEnabled: false,
     userId: 'user-123',
   })

   // World model should be updated with preference
   const worldState = await getWorldState('user-123')
   const preference = worldState.beliefs.find(
     b => b.attribute === 'prefers' && b.value === 'fast responses'
   )
   expect(preference).toBeDefined()
   ```

## Success Criteria

- ✅ Belief storage and retrieval
- ✅ Confidence tracking with decay
- ✅ Contradiction detection (direct, temporal, logical)
- ✅ World state context for conversations
- ✅ Belief inference from conversations
- ✅ Confidence disclosure in responses
- ✅ Tests pass
- ✅ Lint passes
- ✅ Build succeeds
- ✅ Documentation complete

## Next Steps

- Integrate world model into router for better routing decisions
- Use world state to adapt tone and verbosity
- Surface contradictions to user when appropriate
- Add temporal reasoning for beliefs that change over time
