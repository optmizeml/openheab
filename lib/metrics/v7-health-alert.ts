/**
 * V7 — Health Alert
 * Alert if first_command_success < 60%
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { getFirstCommandSuccessRate } from './v6-first-command'

const FIRST_COMMAND_SUCCESS_THRESHOLD = 0.6 // 60%

/**
 * Check first command health and alert if below threshold
 */
export async function checkFirstCommandHealthAlert(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ healthy: boolean; success_rate: number; alert?: string }> {
  const metrics = await getFirstCommandSuccessRate(supabase, organizationId, 7)
  
  if (metrics.total === 0) {
    return {
      healthy: true,
      success_rate: 0,
    }
  }
  
  if (metrics.success_rate < FIRST_COMMAND_SUCCESS_THRESHOLD) {
    return {
      healthy: false,
      success_rate: metrics.success_rate,
      alert: `First command success rate (${(metrics.success_rate * 100).toFixed(1)}%) is below threshold (${(FIRST_COMMAND_SUCCESS_THRESHOLD * 100).toFixed(1)}%)`,
    }
  }
  
  return {
    healthy: true,
    success_rate: metrics.success_rate,
  }
}
