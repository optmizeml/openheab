/**
 * Execution Worker
 * 
 * PHASE 20 — DURABLE EXECUTION QUEUE + WORKERS
 * 
 * Worker pool for executing jobs from queue
 */

import {
  getPendingJobsForUser,
  markJobActive,
  markJobCompleted,
  markJobFailed,
  getJobById,
  type ExecutionJob,
  type QueueConfig,
} from './index'
import { createClient } from '@/lib/supabase/server'
import { isCircuitBreakerTripped } from '../failure-budget'

export interface WorkerConfig extends QueueConfig {
  pollInterval: number // Milliseconds
  maxWorkers: number
}

/**
 * Start worker for user
 */
export async function startWorker(
  userId: string,
  config: WorkerConfig
): Promise<void> {
  // In production, this would run in a separate process/service
  // For now, simulate worker behavior

  const processJobs = async () => {
    try {
      // Get pending jobs for user
      const jobs = await getPendingJobsForUser(userId, config)

      // Process jobs concurrently (up to concurrency limit)
      const promises = jobs.map(job => processJob(job, config))
      await Promise.allSettled(promises)
    } catch (error) {
      console.error('Worker error:', error)
    }
  }

  // Poll for jobs
  const interval = setInterval(processJobs, config.pollInterval)

  // In production, would handle graceful shutdown
  // process.on('SIGTERM', () => {
  //   clearInterval(interval)
  // })
}

/**
 * Process single job
 * PHASE 4.1: Circuit breaker per connector, resume safe
 */
async function processJob(
  job: ExecutionJob,
  config: QueueConfig
): Promise<void> {
  // PHASE 4.2: Check circuit breaker for connector (if action uses a connector)
  const connectorId = extractConnectorId(job.action)
  if (connectorId) {
    const isTripped = await isCircuitBreakerTripped(connectorId)
    if (isTripped) {
      // Circuit breaker is tripped - mark job as failed with special error
      await markJobFailed(
        job.id,
        `Connector ${connectorId} circuit breaker is tripped. Use browser fallback or wait for recovery.`,
        false // Don't retry when circuit breaker is tripped
      )
      return
    }
  }

  // PHASE 3: Check if STOP ALL is active (prevent background execution)
  // Check if user has any paused goals (STOP ALL sets goals to paused)
  const supabase = await createClient()
  const { data: pausedGoals } = await supabase
    .from('goals')
    .select('id')
    .eq('user_id', job.userId)
    .eq('status', 'paused')
    .limit(1)
  
  // Also check if the specific run is paused
  const { data: pausedRun } = await supabase
    .from('execution_runs')
    .select('status')
    .eq('id', job.runId)
    .eq('status', 'paused')
    .single()
  
  if ((pausedGoals && pausedGoals.length > 0) || pausedRun) {
    // STOP ALL is active or run is paused - don't process job
    await markJobFailed(
      job.id,
      'Execution paused by user (STOP ALL active)',
      false // Don't retry when user has stopped execution
    )
    return
  }

  // Mark as active
  await markJobActive(job.id)

  try {
    // Execute job based on action type
    const result = await executeJobAction(job)

    // Mark as completed
    await markJobCompleted(job.id, result)
  } catch (error: any) {
    // Determine if should retry
    const shouldRetry = isRetryableError(error) && job.attempts < job.maxAttempts

    // Mark as failed or retrying
    await markJobFailed(job.id, error.message || 'Execution failed', shouldRetry)

    // If retrying, schedule retry with jitter
    if (shouldRetry) {
      await scheduleRetry(job, config)
    }
  }
}

/**
 * Extract connector ID from action name
 * Actions are typically in format: "connector:action" or "category:action"
 */
function extractConnectorId(action: string): string | null {
  // Check if action contains connector identifier
  // Common patterns: "gmail:send", "hubspot:create_contact", "browser:click"
  const parts = action.split(':')
  if (parts.length >= 2) {
    return parts[0]
  }
  
  // Check for known connector patterns in action name
  const connectorPatterns = ['gmail', 'hubspot', 'salesforce', 'slack', 'notion', 'browser']
  for (const pattern of connectorPatterns) {
    if (action.toLowerCase().includes(pattern)) {
      return pattern
    }
  }
  
  return null
}

/**
 * Execute job action
 */
async function executeJobAction(job: ExecutionJob): Promise<Record<string, any>> {
  // In production, would route to appropriate executor based on action type
  // For now, simulate execution

  const { action, payload } = job

  // Simulate execution delay
  await new Promise(resolve => setTimeout(resolve, 100))

  // Mock result
  return {
    action,
    payload,
    executed: true,
    timestamp: new Date().toISOString(),
  }
}

/**
 * Check if error is retryable
 */
function isRetryableError(error: any): boolean {
  // Retry on network errors, timeouts, rate limits
  // Don't retry on validation errors, authentication errors
  const retryableErrors = [
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
    'rate limit',
    'timeout',
    'temporary',
  ]

  const errorMessage = error.message?.toLowerCase() || ''
  return retryableErrors.some(pattern => errorMessage.includes(pattern))
}

/**
 * Schedule retry for job
 * PHASE 4.1: Retries with jitter to prevent thundering herd
 */
async function scheduleRetry(
  job: ExecutionJob,
  config: QueueConfig
): Promise<void> {
  const supabase = await createClient()

  // Calculate retry delay (exponential backoff with jitter)
  const baseDelay = config.retryDelay * Math.pow(2, job.attempts)
  
  // Add jitter: random value between 0 and 30% of base delay
  // This prevents multiple jobs from retrying at the same time (thundering herd)
  const jitter = Math.random() * (baseDelay * 0.3)
  const delay = Math.floor(baseDelay + jitter)

  // Update job to retry after delay
  await supabase
    .from('execution_jobs')
    .update({
      status: 'pending',
      retry_after: new Date(Date.now() + delay).toISOString(),
    })
    .eq('id', job.id)
}

/**
 * Recover stuck jobs (jobs that have been active too long)
 */
export async function recoverStuckJobs(maxActiveTime: number = 300000): Promise<number> {
  const supabase = await createClient()
  const cutoffTime = new Date(Date.now() - maxActiveTime).toISOString()

  // Find jobs that have been active too long
  const { data: stuckJobs } = await supabase
    .from('execution_jobs')
    .select('id')
    .eq('status', 'active')
    .lt('started_at', cutoffTime)

  if (!stuckJobs || stuckJobs.length === 0) {
    return 0
  }

  // Reset stuck jobs to pending
  await supabase
    .from('execution_jobs')
    .update({
      status: 'pending',
      error: 'Job was stuck and recovered',
    })
    .in('id', stuckJobs.map(j => j.id))

  return stuckJobs.length
}

/**
 * Get worker stats
 */
export async function getWorkerStats(): Promise<{
  activeWorkers: number
  totalJobs: number
  jobsPerMinute: number
}> {
  const supabase = await createClient()

  try {
    const { data: activeJobs } = await supabase
      .from('execution_jobs')
      .select('id, created_at')
      .eq('status', 'active')

    const { data: allJobs } = await supabase
      .from('execution_jobs')
      .select('created_at')
      .gte('created_at', new Date(Date.now() - 60000).toISOString()) // Last minute

    return {
      activeWorkers: activeJobs?.length || 0,
      totalJobs: allJobs?.length || 0,
      jobsPerMinute: allJobs?.length || 0,
    }
  } catch (error) {
    console.warn('Failed to get worker stats:', error)
    return {
      activeWorkers: 0,
      totalJobs: 0,
      jobsPerMinute: 0,
    }
  }
}
