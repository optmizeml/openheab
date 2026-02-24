/**
 * V11 — Load Shock Simulation Guard
 * Prevents queue overflow and handles traffic spikes gracefully
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'

const QUEUE_CAPACITY_THRESHOLD = 0.8 // 80%
const MAX_QUEUE_DEPTH = 100 // Maximum queue depth
const MAX_CONCURRENT_BROWSER = 2 // V12: Hard cap
const MAX_CONCURRENT_RUNTIME = 2 // V12: Hard cap
const MAX_QUEUED_PER_ORG = 15 // V12.3: Hard cap per org (global rate enforcement)

/**
 * Check queue depth and determine if load shedding needed
 */
export async function checkQueueDepth(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{
  allowed: boolean
  queueDepth: number
  capacityPercent: number
  approvalId?: string
  message?: string
}> {
  const service = createServiceClient()

  // Get current queue depth (simplified - would use Redis in production)
  const { count: queueDepth } = await service
    .from('execution_jobs_v6')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'queued')
    .eq('organization_id', organizationId)

  const capacityPercent = (queueDepth ?? 0) / MAX_QUEUE_DEPTH

  if (capacityPercent >= QUEUE_CAPACITY_THRESHOLD) {
    // Create approval_required to shed load
    const commandId = `load-shed-${Date.now()}`
    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: organizationId,
      subject_type: 'system',
      subject_fingerprint: commandId,
      subject_hash: computeSubjectHash('system', commandId),
      approval_type: 'confirm_once',
      requested_action_family: 'wait',
      reason_code: 'load_shed',
      reason_statement: "Processing is delayed. I'll handle this shortly.",
      explanation: {
        what: 'System is busy.',
        why: 'High traffic detected.',
        next: 'Retry after backoff.',
        responsibility: 'System',
      },
    })

    // Record load shed event
    await recordLoadShedEvent(supabase, organizationId, queueDepth ?? 0)

    return {
      allowed: false,
      queueDepth: queueDepth ?? 0,
      capacityPercent,
      approvalId,
      message: "Processing is delayed. I'll handle this shortly.",
    }
  }

  return {
    allowed: true,
    queueDepth: queueDepth ?? 0,
    capacityPercent,
  }
}

/**
 * Record load shed event metric
 */
async function recordLoadShedEvent(
  supabase: SupabaseClient,
  organizationId: string,
  queueDepth: number
): Promise<void> {
  const service = createServiceClient()
  const { createHash } = await import('crypto')

  const orgIdHash = createHash('sha256').update(organizationId).digest('hex').slice(0, 16)

  try {
    await service
      .from('growth_events')
      .insert({
        org_id_hash: orgIdHash,
        event_type: 'load_shed_events',
        metadata: { queue_depth: queueDepth },
        created_at: new Date().toISOString(),
      })
  } catch {
    // Ignore if table doesn't exist
  }
}

/**
 * V12: Check concurrent execution limits
 */
export async function checkConcurrencyLimits(
  supabase: SupabaseClient,
  organizationId: string,
  plane: 'sidecar' | 'runtime_node'
): Promise<{ allowed: boolean; message?: string }> {
  const service = createServiceClient()

  // Count currently executing jobs
  const { count: executingCount } = await service
    .from('execution_jobs_v6')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('plane', plane)
    .eq('status', 'executing')

  const maxConcurrent = plane === 'sidecar' ? MAX_CONCURRENT_BROWSER : MAX_CONCURRENT_RUNTIME

  if ((executingCount ?? 0) >= maxConcurrent) {
    return {
      allowed: false,
      message: "Processing is delayed. I'll handle this shortly.",
    }
  }

  // Check queued jobs per org
  const { count: queuedCount } = await service
    .from('execution_jobs_v6')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'queued')

  if ((queuedCount ?? 0) >= MAX_QUEUED_PER_ORG) {
    return {
      allowed: false,
      message: "Processing is delayed. I'll handle this shortly.",
    }
  }

  return { allowed: true }
}

/**
 * Calculate exponential backoff delay
 */
export function calculateBackoffDelay(attempt: number): number {
  // Exponential backoff: 2^attempt seconds, max 60s
  return Math.min(Math.pow(2, attempt), 60) * 1000
}
