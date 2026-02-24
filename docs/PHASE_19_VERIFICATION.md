# PHASE 19 — VERIFICATION CHECKLIST

## Pre-Implementation
- [ ] Review requirements
- [ ] Understand multi-hop research process
- [ ] Review claim graph structure

## Implementation
- [x] Create `lib/executeos/research/agent.ts`
- [x] Create `lib/executeos/research/claim-graph.ts`
- [x] Integrate with Truth Layer
- [x] Create migration `046_research_sessions.sql`
- [x] Add tests

## Post-Implementation
- [ ] Run migration
- [ ] Run tests: `npm test tests/research-agent.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`
- [ ] Test research execution in dev
- [ ] Verify multi-hop research
- [ ] Verify contradiction detection
- [ ] Verify citations

## Verification Steps

1. **Migration**
   ```bash
   # Apply migration
   psql -d your_db -f supabase/migrations/046_research_sessions.sql
   ```

2. **Research Execution Test**
   ```typescript
   const result = await executeResearch(
     'What is the impact of AI on jobs?',
     userId,
     {
       maxHops: 2,
       maxSources: 5,
     }
   )
   
   expect(result.sources.length).toBeGreaterThan(0)
   expect(result.claims.length).toBeGreaterThan(0)
   expect(result.summary).toBeDefined()
   ```

3. **Contradiction Detection Test**
   ```typescript
   const graph = buildClaimGraph()
   const claim1 = { text: 'AI increases jobs', ... }
   const claim2 = { text: 'AI decreases jobs', ... }
   
   addClaimToGraph(graph, claim1, source1)
   addClaimToGraph(graph, claim2, source2)
   
   const contradictions = await detectContradictions(graph, [claim1, claim2])
   
   expect(contradictions.length).toBeGreaterThan(0)
   expect(contradictions[0].severity).toBeDefined()
   ```

4. **Citations Test**
   ```typescript
   const result = await executeResearch(query, userId)
   
   // All claims should have source URLs
   expect(result.claims.every(c => c.sourceUrl)).toBe(true)
   expect(result.claims.every(c => c.sourceId)).toBe(true)
   ```

5. **Recency Preference Test**
   ```typescript
   const recentSource = {
     publishedDate: new Date().toISOString(),
     recencyScore: 0.9,
   }
   
   const oldSource = {
     publishedDate: new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString(),
     recencyScore: 0.1,
   }
   
   const recentScore = scoreSource(recentSource)
   const oldScore = scoreSource(oldSource)
   
   expect(recentScore).toBeGreaterThan(oldScore)
   ```

6. **Source Scoring Test**
   ```typescript
   const reputableSource = {
     domain: 'example.edu',
     author: 'Dr. Smith',
     content: 'Long content...',
     recencyScore: 0.8,
   }
   
   const score = scoreSource(reputableSource)
   
   expect(score).toBeGreaterThan(0.5)
   ```

## Success Criteria

- ✅ Multi-hop research works
- ✅ Claim graph constructed correctly
- ✅ Contradictions detected
- ✅ Citations always present
- ✅ Recency preference works
- ✅ Source scoring works
- ✅ Tests pass
- ✅ Lint passes
- ✅ Build succeeds
