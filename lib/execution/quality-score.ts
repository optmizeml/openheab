/**
 * EXECUTION QUALITY SCORE — Derived per-org reliability metric (0-100)
 */

import { createServiceClient } from '@/lib/supabase/service'

export interface ExecutionQualityScore {
  score: number // 0-100
  label: 'Stable' | 'Degraded' | 'Volatile'
  successRate7d: number
  budgetBlockRate: number
  conflictRate: number
  retryRate: number
}

export async function computeExecutionQualityScore(organizationId: string): Promise<ExecutionQualityScore> {
  const supabase = createServiceClient()
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  // Success rate (7d)
  const { data: runs7d } = await supabase
    .from('execution_runs')
    .select('status')
    .eq('organization_id', organizationId)
    .gte('started_at', sevenDaysAgo)

  const totalRuns = runs7d?.length || 0
  const succeeded = runs7d?.filter((r: any) => r.status === 'succeeded').length || 0
  const successRate7d = totalRuns > 0 ? succeeded / totalRuns : 1.0

  // Budget block rate (7d)
  const { count: budgetBlocks } = await supabase
    .from('execution_feed_events')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .gte('created_at', sevenDaysAgo)
    .eq('status', 'blocked')
    .ilike('human_summary', '%rate limit%')

  const budgetBlockRate = totalRuns > 0 ? (budgetBlocks || 0) / totalRuns : 0

  // Conflict rate (7d) - from feed events mentioning conflict
  const { count: conflicts } = await supabase
    .from('execution_feed_events')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .gte('created_at', sevenDaysAgo)
    .ilike('human_summary', '%conflict%')

  const conflictRate = totalRuns > 0 ? (conflicts || 0) / totalRuns : 0

  // Retry rate (7d) - from connector queue retries
  const { data: queueItems } = await supabase
    .from('connector_execution_queue')
    .select('attempts')
    .eq('organization_id', organizationId)
    .gte('created_at', sevenDaysAgo)

  const totalAttempts = queueItems?.reduce((sum: number, item: any) => sum + (item.attempts || 1), 0) || 0
  const retryRate = queueItems && queueItems.length > 0 ? (totalAttempts - queueItems.length) / queueItems.length : 0

  // Compute score (weighted)
  // Success rate: 50% weight
  // Budget blocks: -20% per 10% block rate
  // Conflicts: -15% per 10% conflict rate
  // Retries: -15% per 10% retry rate
  let score = successRate7d * 50
  score -= Math.min(budgetBlockRate * 200, 20) // Max -20 points
  score -= Math.min(conflictRate * 150, 15) // Max -15 points
  score -= Math.min(retryRate * 150, 15) // Max -15 points
  score = Math.max(0, Math.min(100, score))

  // Label
  let label: 'Stable' | 'Degraded' | 'Volatile'
  if (score >= 80) {
    label = 'Stable'
  } else if (score >= 50) {
    label = 'Degraded'
  } else {
    label = 'Volatile'
  }

  return {
    score: Math.round(score),
    label,
    successRate7d,
    budgetBlockRate,
    conflictRate,
    retryRate,
  }
}
