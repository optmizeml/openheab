/**
 * Durable Execution Queue
 * 
 * PHASE 20 — DURABLE EXECUTION QUEUE + WORKERS
 * 
 * Replace fragile in-process execution with durable queue:
 * - Job queue (BullMQ or equivalent)
 * - Worker pool
 * - Per-user concurrency limits
 * - Backpressure
 * - Step-level idempotency keys
 * - Exactly-once semantics for external actions
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export type JobStatus = 'pending' | 'active' | 'completed' | 'failed' | 'retrying' | 'cancelled'
export type JobPriority = 'low' | 'normal' | 'high' | 'urgent'

export interface ExecutionJob {
  id: string
  userId: string
  runId: string
  stepId: string
  action: string
  payload: Record<string, any>
  idempotencyKey: string
  priority: JobPriority
  status: JobStatus
  attempts: number
  maxAttempts: number
  createdAt: string
  startedAt?: string
  completedAt?: string
  error?: string
  result?: Record<string, any>
}

export interface QueueConfig {
  concurrency: number // Per-user concurrency limit
  backpressureThreshold: number // Max pending jobs per user
  retryDelay: number // Milliseconds
  maxRetries: number
}

/**
 * Create execution job
 */
export async function createExecutionJob(
  userId: string,
  runId: string,
  stepId: string,
  action: string,
  payload: Record<string, any>,
  options?: {
    priority?: JobPriority
    idempotencyKey?: string
    maxAttempts?: number
  }
): Promise<ExecutionJob> {
  const supabase = await createClient()

  // Generate idempotency key if not provided
  const idempotencyKey = options?.idempotencyKey || generateIdempotencyKey(userId, runId, stepId, action, payload)

  // Check if job with same idempotency key already exists
  const existingJob = await getJobByIdempotencyKey(idempotencyKey)
  if (existingJob && (existingJob.status === 'completed' || existingJob.status === 'active')) {
    // Return existing job to prevent duplicate execution
    return existingJob
  }

  const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const job: ExecutionJob = {
    id: jobId,
    userId,
    runId,
    stepId,
    action,
    payload,
    idempotencyKey,
    priority: options?.priority || 'normal',
    status: 'pending',
    attempts: 0,
    maxAttempts: options?.maxAttempts || 3,
    createdAt: new Date().toISOString(),
  }

  // Store job
  await supabase.from('execution_jobs').insert({
    id: job.id,
    user_id: userId,
    run_id: runId,
    step_id: stepId,
    action: action,
    payload: JSON.stringify(payload),
    idempotency_key: idempotencyKey,
    priority: job.priority,
    status: job.status,
    attempts: job.attempts,
    max_attempts: job.maxAttempts,
    created_at: job.createdAt,
  })

  return job
}

/**
 * Generate idempotency key
 */
export function generateIdempotencyKey(
  userId: string,
  runId: string,
  stepId: string,
  action: string,
  payload: Record<string, any>
): string {
  // Create deterministic key from job parameters
  const keyData = `${userId}:${runId}:${stepId}:${action}:${JSON.stringify(payload)}`
  return crypto.createHash('sha256').update(keyData).digest('hex')
}

/**
 * Get job by idempotency key
 */
export async function getJobByIdempotencyKey(idempotencyKey: string): Promise<ExecutionJob | null> {
  const supabase = await createClient()

  try {
    const { data: job } = await supabase
      .from('execution_jobs')
      .select('*')
      .eq('idempotency_key', idempotencyKey)
      .order('created_at', { ascending: false })
      .limit(1)
      .single()

    if (!job) {
      return null
    }

    return {
      id: job.id,
      userId: job.user_id,
      runId: job.run_id,
      stepId: job.step_id,
      action: job.action,
      payload: job.payload ? JSON.parse(job.payload) : {},
      idempotencyKey: job.idempotency_key,
      priority: job.priority,
      status: job.status,
      attempts: job.attempts,
      maxAttempts: job.max_attempts,
      createdAt: job.created_at,
      startedAt: job.started_at,
      completedAt: job.completed_at,
      error: job.error,
      result: job.result ? JSON.parse(job.result) : undefined,
    }
  } catch (error) {
    console.warn('Failed to get job by idempotency key:', error)
    return null
  }
}

/**
 * Get pending jobs for user (respecting concurrency limits)
 */
export async function getPendingJobsForUser(
  userId: string,
  config: QueueConfig
): Promise<ExecutionJob[]> {
  const supabase = await createClient()

  // Check active jobs count
  const { data: activeJobs } = await supabase
    .from('execution_jobs')
    .select('id')
    .eq('user_id', userId)
    .eq('status', 'active')

  const activeCount = activeJobs?.length || 0

  // If at concurrency limit, return empty
  if (activeCount >= config.concurrency) {
    return []
  }

  // Get pending jobs up to concurrency limit
  const limit = config.concurrency - activeCount

  try {
    const { data: jobs } = await supabase
      .from('execution_jobs')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .order('priority', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(limit)

    if (!jobs) {
      return []
    }

    return jobs.map(job => ({
      id: job.id,
      userId: job.user_id,
      runId: job.run_id,
      stepId: job.step_id,
      action: job.action,
      payload: job.payload ? JSON.parse(job.payload) : {},
      idempotencyKey: job.idempotency_key,
      priority: job.priority,
      status: job.status,
      attempts: job.attempts,
      maxAttempts: job.max_attempts,
      createdAt: job.created_at,
      startedAt: job.started_at,
      completedAt: job.completed_at,
      error: job.error,
      result: job.result ? JSON.parse(job.result) : undefined,
    }))
  } catch (error) {
    console.warn('Failed to get pending jobs:', error)
    return []
  }
}

/**
 * Check backpressure (too many pending jobs)
 */
export async function checkBackpressure(
  userId: string,
  config: QueueConfig
): Promise<{ blocked: boolean; reason?: string }> {
  const supabase = await createClient()

  const { data: pendingJobs } = await supabase
    .from('execution_jobs')
    .select('id')
    .eq('user_id', userId)
    .eq('status', 'pending')

  const pendingCount = pendingJobs?.length || 0

  if (pendingCount >= config.backpressureThreshold) {
    return {
      blocked: true,
      reason: `Too many pending jobs (${pendingCount} >= ${config.backpressureThreshold})`,
    }
  }

  return { blocked: false }
}

/**
 * Mark job as active
 */
export async function markJobActive(jobId: string): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('execution_jobs')
    .update({
      status: 'active',
      started_at: new Date().toISOString(),
      attempts: supabase.rpc('increment_attempts', { job_id: jobId }) as any, // Use RPC or direct SQL
    })
    .eq('id', jobId)
}

/**
 * Mark job as completed
 */
export async function markJobCompleted(
  jobId: string,
  result: Record<string, any>
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('execution_jobs')
    .update({
      status: 'completed',
      completed_at: new Date().toISOString(),
      result: JSON.stringify(result),
    })
    .eq('id', jobId)
}

/**
 * Mark job as failed
 */
export async function markJobFailed(
  jobId: string,
  error: string,
  shouldRetry: boolean = false
): Promise<void> {
  const supabase = await createClient()

  const job = await getJobById(jobId)
  if (!job) {
    return
  }

  if (shouldRetry && job.attempts < job.maxAttempts) {
    // Mark for retry
    await supabase
      .from('execution_jobs')
      .update({
        status: 'retrying',
        error,
        attempts: supabase.rpc('increment_attempts', { job_id: jobId }) as any, // Use RPC or direct SQL
      })
      .eq('id', jobId)
  } else {
    // Mark as failed
    await supabase
      .from('execution_jobs')
      .update({
        status: 'failed',
        completed_at: new Date().toISOString(),
        error,
      })
      .eq('id', jobId)
  }
}

/**
 * Get job by ID
 */
export async function getJobById(jobId: string): Promise<ExecutionJob | null> {
  const supabase = await createClient()

  try {
    const { data: job } = await supabase
      .from('execution_jobs')
      .select('*')
      .eq('id', jobId)
      .single()

    if (!job) {
      return null
    }

    return {
      id: job.id,
      userId: job.user_id,
      runId: job.run_id,
      stepId: job.step_id,
      action: job.action,
      payload: job.payload ? JSON.parse(job.payload) : {},
      idempotencyKey: job.idempotency_key,
      priority: job.priority,
      status: job.status,
      attempts: job.attempts,
      maxAttempts: job.max_attempts,
      createdAt: job.created_at,
      startedAt: job.started_at,
      completedAt: job.completed_at,
      error: job.error,
      result: job.result ? JSON.parse(job.result) : undefined,
    }
  } catch (error) {
    console.warn('Failed to get job:', error)
    return null
  }
}

/**
 * Get queue stats for user
 */
export async function getQueueStats(userId: string): Promise<{
  pending: number
  active: number
  completed: number
  failed: number
  retrying: number
}> {
  const supabase = await createClient()

  try {
    const { data: stats } = await supabase
      .from('execution_jobs')
      .select('status')
      .eq('user_id', userId)

    if (!stats) {
      return {
        pending: 0,
        active: 0,
        completed: 0,
        failed: 0,
        retrying: 0,
      }
    }

    return {
      pending: stats.filter(s => s.status === 'pending').length,
      active: stats.filter(s => s.status === 'active').length,
      completed: stats.filter(s => s.status === 'completed').length,
      failed: stats.filter(s => s.status === 'failed').length,
      retrying: stats.filter(s => s.status === 'retrying').length,
    }
  } catch (error) {
    console.warn('Failed to get queue stats:', error)
    return {
      pending: 0,
      active: 0,
      completed: 0,
      failed: 0,
      retrying: 0,
    }
  }
}
