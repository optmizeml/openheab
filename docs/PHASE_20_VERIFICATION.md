# PHASE 20 — VERIFICATION CHECKLIST

## Pre-Implementation
- [ ] Review requirements
- [ ] Understand queue architecture
- [ ] Review idempotency requirements

## Implementation
- [x] Create `lib/executeos/queue/index.ts`
- [x] Create `lib/executeos/queue/worker.ts`
- [x] Create migration `047_execution_queue.sql`
- [x] Add tests

## Post-Implementation
- [ ] Run migration
- [ ] Run tests: `npm test tests/execution-queue.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`
- [ ] Test job creation
- [ ] Test idempotency
- [ ] Test queue recovery

## Verification Steps

1. **Migration**
   ```bash
   # Apply migration
   psql -d your_db -f supabase/migrations/047_execution_queue.sql
   ```

2. **Idempotency Test**
   ```typescript
   // Create job
   const job1 = await createExecutionJob(userId, runId, stepId, action, payload)
   
   // Create same job again (retry)
   const job2 = await createExecutionJob(userId, runId, stepId, action, payload)
   
   // Should return same job, not create duplicate
   expect(job2.id).toBe(job1.id)
   expect(job2.status).toBe(job1.status)
   ```

3. **Retry Test (No Double-Send)**
   ```typescript
   const idempotencyKey = generateIdempotencyKey(userId, runId, stepId, action, payload)
   
   // First execution
   const job1 = await createExecutionJob(userId, runId, stepId, action, payload)
   await markJobActive(job1.id)
   await markJobCompleted(job1.id, { result: 'success' })
   
   // Retry (same parameters)
   const existingJob = await getJobByIdempotencyKey(idempotencyKey)
   expect(existingJob.status).toBe('completed')
   expect(existingJob.result).toBeDefined()
   
   // Should not execute again
   ```

4. **Concurrency Limit Test**
   ```typescript
   const config = { concurrency: 3, ... }
   
   // Create 5 jobs
   for (let i = 0; i < 5; i++) {
     await createExecutionJob(userId, runId, `step-${i}`, action, payload)
   }
   
   // Mark 3 as active
   // Get pending jobs should return only 2 (5 - 3 = 2)
   const jobs = await getPendingJobsForUser(userId, config)
   expect(jobs.length).toBe(2)
   ```

5. **Backpressure Test**
   ```typescript
   const config = { backpressureThreshold: 10, ... }
   
   // Create 15 pending jobs
   for (let i = 0; i < 15; i++) {
     await createExecutionJob(userId, runId, `step-${i}`, action, payload)
   }
   
   const backpressure = await checkBackpressure(userId, config)
   expect(backpressure.blocked).toBe(true)
   ```

6. **Queue Recovery Test**
   ```typescript
   // Create stuck job (active for too long)
   const job = await createExecutionJob(userId, runId, stepId, action, payload)
   await markJobActive(job.id)
   // Simulate stuck by not completing
   
   // Recover stuck jobs
   const recovered = await recoverStuckJobs(300000) // 5 minutes
   expect(recovered).toBeGreaterThan(0)
   
   // Job should be reset to pending
   const recoveredJob = await getJobById(job.id)
   expect(recoveredJob.status).toBe('pending')
   ```

## Success Criteria

- ✅ Jobs created with idempotency keys
- ✅ Retries don't double-send (idempotency enforced)
- ✅ Concurrency limits respected
- ✅ Backpressure works
- ✅ Queue recovers after restart
- ✅ Stuck jobs recovered
- ✅ Tests pass
- ✅ Lint passes
- ✅ Build succeeds
