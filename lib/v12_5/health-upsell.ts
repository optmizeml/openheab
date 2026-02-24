/**
 * V12.5 — Health-Based Upsell
 * If strict_mode triggered due to heavy usage AND user hitting limits → suggest Pro.
 * Never manipulate. Never exaggerate.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { isStrictModeEnabled } from '@/lib/v11/health-guard'

export interface HealthUpsellCheck {
  shouldSuggest: boolean
  copy: string
}

const HEALTH_UPSELL_COPY = 'Pro removes constraints when usage is high.'

/**
 * Check if health-based Pro upsell should be shown. Never manipulates or blocks execution.
 */
export async function shouldShowHealthUpsell(organizationId: string): Promise<HealthUpsellCheck> {
  const service = createServiceClient()

  const strictMode = await isStrictModeEnabled(service, organizationId)
  if (!strictMode) {
    return { shouldSuggest: false, copy: HEALTH_UPSELL_COPY }
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  let recentCommands = 0
  try {
    const res = await service
      .from('command_requests')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', sevenDaysAgo)
    recentCommands = res.count ?? 0
  } catch {
    // use 0
  }

  let queueDepth = 0
  try {
    const res = await service
      .from('execution_jobs_v6')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'queued')
    queueDepth = res.count ?? 0
  } catch {
    // use 0
  }

  const hittingLimits = recentCommands > 50 || queueDepth > 10

  return {
    shouldSuggest: hittingLimits,
    copy: HEALTH_UPSELL_COPY,
  }
}
