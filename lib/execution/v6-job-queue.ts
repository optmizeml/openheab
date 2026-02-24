/**
 * V6 — Execution Job Queue with Subject Hash Isolation
 * Only 1 running job per subject_hash
 * Concurrency limits by tier
 * Failed >3 attempts → dead_letter
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { getUserPlan } from '@/lib/billing/plans'
import { tierFromPlanId } from '@/lib/monetization/v51-tiers'

export interface ExecutionJobV6 {
  id: string
  organization_id: string
  subject_hash: string
  status: 'queued' | 'running' | 'completed' | 'failed' | 'dead_letter'
  attempt_count: number
  last_error_code?: string
  created_at: string
  updated_at: string
  execution_event_id?: string
  plane_type?: string
  action_family?: string
}

const CONCURRENCY_LIMITS = {
  free: 1,
  growth: 5,
  enterprise: 20,
} as const

/**
 * Get concurrency limit for organization tier
 */
async function getConcurrencyLimit(organizationId: string, userId: string): Promise<number> {
  const plan = await getUserPlan(userId)
  const tier = tierFromPlanId(plan.tier as string)
  return CONCURRENCY_LIMITS[tier] ?? CONCURRENCY_LIMITS.free
}

/**
 * Check if subject_hash has running job (only 1 running per subject_hash)
 */
async function hasRunningJobForSubject(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string
): Promise<boolean> {
  const { data } = await supabase
    .from('execution_jobs_v6')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('subject_hash', subjectHash)
    .eq('status', 'running')
    .limit(1)
    .maybeSingle()
  
  return !!data
}

/**
 * Check concurrency limit for organization
 */
async function checkConcurrencyLimit(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string
): Promise<{ allowed: boolean; reason?: string }> {
  const limit = await getConcurrencyLimit(organizationId, userId)
  const { count } = await supabase
    .from('execution_jobs_v6')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'running')
  
  const runningCount = count ?? 0
  if (runningCount >= limit) {
    return {
      allowed: false,
      reason: `Concurrency limit reached (${runningCount}/${limit})`,
    }
  }
  
  return { allowed: true }
}

/**
 * Create execution job (V6)
 */
export async function createExecutionJobV6(
  organizationId: string,
  userId: string,
  subjectHash: string,
  options: {
    execution_event_id?: string
    plane_type?: string
    action_family?: string
  } = {}
): Promise<{ job_id: string; queued: boolean; reason?: string }> {
  const service = createServiceClient()
  
  // Check if subject_hash already has running job
  const hasRunning = await hasRunningJobForSubject(service, organizationId, subjectHash)
  if (hasRunning) {
    return {
      job_id: '',
      queued: false,
      reason: 'Subject hash already has running job',
    }
  }
  
  // Check concurrency limit
  const concurrencyCheck = await checkConcurrencyLimit(service, organizationId, userId)
  if (!concurrencyCheck.allowed) {
    return {
      job_id: '',
      queued: false,
      reason: concurrencyCheck.reason,
    }
  }
  
  // Create job
  const { data, error } = await service
    .from('execution_jobs_v6')
    .insert({
      organization_id: organizationId,
      subject_hash: subjectHash,
      status: 'queued',
      attempt_count: 0,
      execution_event_id: options.execution_event_id,
      plane_type: options.plane_type,
      action_family: options.action_family,
    })
    .select('id')
    .single()
  
  if (error || !data) {
    return {
      job_id: '',
      queued: false,
      reason: error?.message ?? 'Failed to create job',
    }
  }
  
  return {
    job_id: (data as { id: string }).id,
    queued: true,
  }
}

/**
 * Mark job as running
 */
export async function markJobRunning(jobId: string): Promise<void> {
  const service = createServiceClient()
  try {
    await service
      .from('execution_jobs_v6')
      .update({
        status: 'running',
        updated_at: new Date().toISOString(),
      })
      .eq('id', jobId)
  } catch {}
}

/**
 * Mark job as completed
 */
export async function markJobCompleted(jobId: string): Promise<void> {
  const service = createServiceClient()
  try {
    await service
      .from('execution_jobs_v6')
      .update({
        status: 'completed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', jobId)
  } catch {}
}

/**
 * Mark job as failed (increment attempt_count, move to dead_letter if >3)
 */
export async function markJobFailed(
  jobId: string,
  errorCode: string,
  errorMessage?: string
): Promise<void> {
  const service = createServiceClient()
  
  // Get current job
  const { data: job } = await service
    .from('execution_jobs_v6')
    .select('*')
    .eq('id', jobId)
    .single()
  
  if (!job) return
  
  const attemptCount = (job.attempt_count ?? 0) + 1
  
  if (attemptCount > 3) {
    // Move to dead_letter
    try {
      await service
        .from('execution_dead_letters')
        .insert({
          organization_id: job.organization_id,
          subject_hash: job.subject_hash,
          execution_job_id: jobId,
          attempt_count: attemptCount,
          last_error_code: errorCode,
          error_message: errorMessage,
          execution_event_id: job.execution_event_id,
          plane_type: job.plane_type,
          action_family: job.action_family,
        })
    } catch {}
    // Mark job as dead_letter
    try {
      await service
        .from('execution_jobs_v6')
        .update({
          status: 'dead_letter',
          attempt_count: attemptCount,
          last_error_code: errorCode,
          updated_at: new Date().toISOString(),
        })
        .eq('id', jobId)
    } catch {}
  } else {
    // Increment attempt_count, mark as failed
    try {
      await service
        .from('execution_jobs_v6')
        .update({
          status: 'failed',
          attempt_count: attemptCount,
          last_error_code: errorCode,
          updated_at: new Date().toISOString(),
        })
        .eq('id', jobId)
    } catch {}
  }
}
