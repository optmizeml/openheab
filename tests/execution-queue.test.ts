/**
 * Execution Queue Tests
 * 
 * Tests for PHASE 20 — DURABLE EXECUTION QUEUE + WORKERS
 * 
 * Tests for:
 * - Job creation with idempotency
 * - Retries don't double-send
 * - Idempotency enforced
 * - Queue recovers after restart
 * - Concurrency limits
 * - Backpressure
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  createExecutionJob,
  generateIdempotencyKey,
  getJobByIdempotencyKey,
  getPendingJobsForUser,
  checkBackpressure,
  markJobActive,
  markJobCompleted,
  markJobFailed,
  getJobById,
  getQueueStats,
  type ExecutionJob,
  type QueueConfig,
} from '@/lib/executeos/queue/index'
import {
  startWorker,
  recoverStuckJobs,
  getWorkerStats,
  type WorkerConfig,
} from '@/lib/executeos/queue/worker'
// Mock Supabase - create mock inside factory to avoid hoisting issues
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  const mockSupabase: any = {
    from: vi.fn(() => queryChain),
    insert: vi.fn(() => queryChain),
    select: vi.fn(() => queryChain),
    update: vi.fn(() => queryChain),
    delete: vi.fn(() => queryChain),
    eq: vi.fn(() => queryChain),
    neq: vi.fn(() => queryChain),
    gt: vi.fn(() => queryChain),
    gte: vi.fn(() => queryChain),
    lt: vi.fn(() => queryChain),
    lte: vi.fn(() => queryChain),
    like: vi.fn(() => queryChain),
    ilike: vi.fn(() => queryChain),
    is: vi.fn(() => queryChain),
    in: vi.fn(() => queryChain),
    contains: vi.fn(() => queryChain),
    or: vi.fn(() => queryChain),
    and: vi.fn(() => queryChain),
    order: vi.fn(() => queryChain),
    limit: vi.fn(() => queryChain),
    range: vi.fn(() => queryChain),
    single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
    // RPC calls
    rpc: vi.fn(() => Promise.resolve({ data: null, error: null })),
  }
  
  // Add rpc to queryChain as well
  queryChain.rpc = vi.fn(() => Promise.resolve({ data: null, error: null }))
  
  return {
    createClient: vi.fn(async () => mockSupabase),
  }
})

// Get the mock instance for use in tests
let mockSupabase: any
let queryChain: any

describe('Execution Queue', () => {
  const testUserId = 'user-123'
  const testRunId = 'run-456'
  const testStepId = 'step-789'
  const testAction = 'email.send'
  const testPayload = { to: 'test@example.com', subject: 'Test' }

  const defaultConfig: QueueConfig = {
    concurrency: 5,
    backpressureThreshold: 100,
    retryDelay: 1000,
    maxRetries: 3,
  }

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from() // Get the query chain instance
  })

  describe('Job Creation', () => {
    it('should create execution job', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve)) // Insert
      queryChain.single.mockResolvedValueOnce({ data: null, error: null }) // No existing job

      const job = await createExecutionJob(
        testUserId,
        testRunId,
        testStepId,
        testAction,
        testPayload
      )

      expect(job.id).toBeDefined()
      expect(job.userId).toBe(testUserId)
      expect(job.runId).toBe(testRunId)
      expect(job.stepId).toBe(testStepId)
      expect(job.action).toBe(testAction)
      expect(job.idempotencyKey).toBeDefined()
      expect(job.status).toBe('pending')
    })

    it('should generate idempotency key', () => {
      const key1 = generateIdempotencyKey(testUserId, testRunId, testStepId, testAction, testPayload)
      const key2 = generateIdempotencyKey(testUserId, testRunId, testStepId, testAction, testPayload)

      // Same inputs should generate same key
      expect(key1).toBe(key2)
    })

    it('should prevent duplicate jobs with same idempotency key', async () => {
      const existingJob: ExecutionJob = {
        id: 'existing-job',
        userId: testUserId,
        runId: testRunId,
        stepId: testStepId,
        action: testAction,
        payload: testPayload,
        idempotencyKey: 'test-key',
        priority: 'normal',
        status: 'completed',
        attempts: 1,
        maxAttempts: 3,
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
      }

      queryChain.single.mockResolvedValueOnce({
        data: {
          id: existingJob.id,
          user_id: existingJob.userId,
          run_id: existingJob.runId,
          step_id: existingJob.stepId,
          action: existingJob.action,
          payload: JSON.stringify(existingJob.payload),
          idempotency_key: existingJob.idempotencyKey,
          priority: existingJob.priority,
          status: existingJob.status,
          attempts: existingJob.attempts,
          max_attempts: existingJob.maxAttempts,
          created_at: existingJob.createdAt,
          completed_at: existingJob.completedAt,
        },
        error: null,
      })

      const job = await createExecutionJob(
        testUserId,
        testRunId,
        testStepId,
        testAction,
        testPayload,
        { idempotencyKey: 'test-key' }
      )

      // Should return existing job, not create new one
      expect(job.id).toBe(existingJob.id)
      expect(job.status).toBe('completed')
    })
  })

  describe('Idempotency', () => {
    it('should enforce idempotency - retries don\'t double-send', async () => {
      const idempotencyKey = generateIdempotencyKey(testUserId, testRunId, testStepId, testAction, testPayload)

      // First job
      queryChain.single.mockResolvedValueOnce({ data: null, error: null })
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const job1 = await createExecutionJob(
        testUserId,
        testRunId,
        testStepId,
        testAction,
        testPayload
      )

      // Second job with same parameters (retry)
      queryChain.single.mockResolvedValueOnce({
        data: {
          id: job1.id,
          user_id: job1.userId,
          run_id: job1.runId,
          step_id: job1.stepId,
          action: job1.action,
          payload: JSON.stringify(job1.payload),
          idempotency_key: job1.idempotencyKey,
          priority: job1.priority,
          status: 'completed',
          attempts: 1,
          max_attempts: 3,
          created_at: job1.createdAt,
          completed_at: new Date().toISOString(),
        },
        error: null,
      })

      const job2 = await createExecutionJob(
        testUserId,
        testRunId,
        testStepId,
        testAction,
        testPayload
      )

      // Should return existing job, not create duplicate
      expect(job2.id).toBe(job1.id)
      expect(job2.status).toBe('completed')
    })
  })

  describe('Concurrency Limits', () => {
    it('should respect per-user concurrency limits', async () => {
      const config: QueueConfig = {
        concurrency: 3,
        backpressureThreshold: 100,
        retryDelay: 1000,
        maxRetries: 3,
      }

      // Mock 3 active jobs
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [{ id: 'job1' }, { id: 'job2' }, { id: 'job3' }],
        error: null,
      }).then(resolve))

      const jobs = await getPendingJobsForUser(testUserId, config)

      // Should return empty since at concurrency limit
      expect(jobs.length).toBe(0)
    })

    it('should return pending jobs up to concurrency limit', async () => {
      const config: QueueConfig = {
        concurrency: 5,
        backpressureThreshold: 100,
        retryDelay: 1000,
        maxRetries: 3,
      }

      // Mock 2 active jobs, 10 pending
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [{ id: 'active1' }, { id: 'active2' }],
          error: null,
        }).then(resolve))
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: Array.from({ length: 10 }, (_, i) => ({
            id: `pending-${i}`,
            user_id: testUserId,
            run_id: testRunId,
            step_id: testStepId,
            action: testAction,
            payload: JSON.stringify(testPayload),
            idempotency_key: `key-${i}`,
            priority: 'normal',
            status: 'pending',
            attempts: 0,
            max_attempts: 3,
            created_at: new Date().toISOString(),
          })),
          error: null,
        }).then(resolve))

      const jobs = await getPendingJobsForUser(testUserId, config)

      // Should return only 3 jobs (5 - 2 active = 3)
      expect(jobs.length).toBe(3)
    })
  })

  describe('Backpressure', () => {
    it('should block when backpressure threshold exceeded', async () => {
      const config: QueueConfig = {
        concurrency: 5,
        backpressureThreshold: 10,
        retryDelay: 1000,
        maxRetries: 3,
      }

      // Mock 15 pending jobs
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: Array.from({ length: 15 }, () => ({ id: 'pending' })),
        error: null,
      }).then(resolve))

      const result = await checkBackpressure(testUserId, config)

      expect(result.blocked).toBe(true)
      expect(result.reason).toContain('Too many pending jobs')
    })

    it('should allow when below backpressure threshold', async () => {
      const config: QueueConfig = {
        concurrency: 5,
        backpressureThreshold: 10,
        retryDelay: 1000,
        maxRetries: 3,
      }

      // Mock 5 pending jobs
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: Array.from({ length: 5 }, () => ({ id: 'pending' })),
        error: null,
      }).then(resolve))

      const result = await checkBackpressure(testUserId, config)

      expect(result.blocked).toBe(false)
    })
  })

  describe('Job Status Updates', () => {
    it('should mark job as active', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      await markJobActive('job-123')

      expect(queryChain.update).toHaveBeenCalled()
    })

    it('should mark job as completed', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      await markJobCompleted('job-123', { result: 'success' })

      expect(queryChain.update).toHaveBeenCalled()
    })

    it('should mark job as failed with retry', async () => {
      const job: ExecutionJob = {
        id: 'job-123',
        userId: testUserId,
        runId: testRunId,
        stepId: testStepId,
        action: testAction,
        payload: testPayload,
        idempotencyKey: 'key-123',
        priority: 'normal',
        status: 'active',
        attempts: 1,
        maxAttempts: 3,
        createdAt: new Date().toISOString(),
      }

      queryChain.single.mockResolvedValueOnce({
        data: {
          id: job.id,
          user_id: job.userId,
          run_id: job.runId,
          step_id: job.stepId,
          action: job.action,
          payload: JSON.stringify(job.payload),
          idempotency_key: job.idempotencyKey,
          priority: job.priority,
          status: job.status,
          attempts: job.attempts,
          max_attempts: job.maxAttempts,
          created_at: job.createdAt,
        },
        error: null,
      })
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      await markJobFailed('job-123', 'Temporary error', true)

      expect(queryChain.update).toHaveBeenCalled()
    })
  })

  describe('Queue Recovery', () => {
    it('should recover stuck jobs after restart', async () => {
      const cutoffTime = new Date(Date.now() - 300000).toISOString()

      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [
            { id: 'stuck-1' },
            { id: 'stuck-2' },
          ],
          error: null,
        }).then(resolve))
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({ data: [], error: null }).then(resolve))

      const recovered = await recoverStuckJobs(300000)

      expect(recovered).toBe(2)
      expect(queryChain.update).toHaveBeenCalled()
    })
  })

  describe('Queue Stats', () => {
    it('should get queue stats for user', async () => {
      queryChain.then.mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
        data: [
          { status: 'pending' },
          { status: 'pending' },
          { status: 'active' },
          { status: 'completed' },
          { status: 'completed' },
          { status: 'failed' },
        ],
        error: null,
      }).then(resolve))

      const stats = await getQueueStats(testUserId)

      expect(stats.pending).toBe(2)
      expect(stats.active).toBe(1)
      expect(stats.completed).toBe(2)
      expect(stats.failed).toBe(1)
    })
  })
})
