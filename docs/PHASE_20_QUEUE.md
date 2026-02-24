# PHASE 20 — DURABLE EXECUTION QUEUE + WORKERS

## Overview

Durable execution queue system that replaces fragile in-process execution with a robust, recoverable queue infrastructure.

## Features

### Durable Queue
- **Job Persistence**: All jobs stored in database
- **Idempotency**: Step-level idempotency keys prevent duplicate execution
- **Exactly-Once Semantics**: External actions executed exactly once
- **Priority Support**: Jobs can have different priorities
- **Retry Logic**: Automatic retry with exponential backoff

### Worker Pool
- **Concurrency Limits**: Per-user concurrency limits
- **Backpressure**: Blocks new jobs when queue is full
- **Worker Recovery**: Recovers stuck jobs after restart
- **Job Status Tracking**: Real-time job status updates

### Reliability
- **Queue Recovery**: Survives server restarts
- **Stuck Job Detection**: Automatically recovers jobs stuck in "active" state
- **Retry Management**: Configurable retry delays and max attempts
- **Error Handling**: Graceful error handling with retry logic

## Files

- `lib/executeos/queue/index.ts` - Queue infrastructure
- `lib/executeos/queue/worker.ts` - Worker pool logic
- `supabase/migrations/047_execution_queue.sql` - Database schema

## Queue Configuration

```typescript
const config: QueueConfig = {
  concurrency: 5, // Max concurrent jobs per user
  backpressureThreshold: 100, // Max pending jobs per user
  retryDelay: 1000, // Base retry delay (ms)
  maxRetries: 3, // Max retry attempts
}
```

## Idempotency

Every job has an idempotency key generated from:
- User ID
- Run ID
- Step ID
- Action
- Payload

Same inputs = same key = same job (no duplicates).

## Job Lifecycle

1. **Pending**: Job created, waiting to be processed
2. **Active**: Job being processed by worker
3. **Completed**: Job finished successfully
4. **Failed**: Job failed and won't retry
5. **Retrying**: Job failed but will retry
6. **Cancelled**: Job cancelled by user

## Database Schema

### `execution_jobs`
- `id`: Job ID
- `user_id`: User who owns job
- `run_id`: Execution run ID
- `step_id`: Step ID
- `action`: Action to execute
- `payload`: JSONB action payload
- `idempotency_key`: Unique idempotency key
- `priority`: low, normal, high, urgent
- `status`: pending, active, completed, failed, retrying, cancelled
- `attempts`: Current attempt count
- `max_attempts`: Maximum retry attempts
- `error`: Error message if failed
- `result`: JSONB result if completed
- `retry_after`: When to retry (if retrying)
- `created_at`: Job creation time
- `started_at`: When job started processing
- `completed_at`: When job completed

## Usage

```typescript
// Create job
const job = await createExecutionJob(
  userId,
  runId,
  stepId,
  'email.send',
  { to: 'user@example.com', subject: 'Hello' },
  {
    priority: 'high',
    maxAttempts: 5,
  }
)

// Check idempotency
const existingJob = await getJobByIdempotencyKey(idempotencyKey)
if (existingJob && existingJob.status === 'completed') {
  // Job already executed, use result
  return existingJob.result
}

// Check backpressure
const backpressure = await checkBackpressure(userId, config)
if (backpressure.blocked) {
  // Queue is full, wait or reject
}

// Get pending jobs (respects concurrency limits)
const jobs = await getPendingJobsForUser(userId, config)

// Process job
await markJobActive(job.id)
try {
  const result = await executeAction(job)
  await markJobCompleted(job.id, result)
} catch (error) {
  await markJobFailed(job.id, error.message, shouldRetry)
}
```

## Worker

```typescript
// Start worker for user
await startWorker(userId, {
  concurrency: 5,
  backpressureThreshold: 100,
  retryDelay: 1000,
  maxRetries: 3,
  pollInterval: 1000, // Poll every second
  maxWorkers: 10,
})

// Recover stuck jobs (run periodically)
const recovered = await recoverStuckJobs(300000) // 5 minutes
```

## Dev Verification Checklist

- [ ] Run migration: `047_execution_queue.sql`
- [ ] Test job creation
- [ ] Test idempotency (retries don't double-send)
- [ ] Test concurrency limits
- [ ] Test backpressure
- [ ] Test job recovery after restart
- [ ] Test retry logic
- [ ] Run tests: `npm test tests/execution-queue.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/execution-queue.test.ts
```

## Production Considerations

In production, workers should:
- Run in separate processes/services
- Use message queue (Redis, RabbitMQ, etc.) for job distribution
- Implement proper health checks
- Handle graceful shutdown
- Monitor queue depth and worker health
- Alert on stuck jobs or queue buildup
