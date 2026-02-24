/**
 * V12 — Global Template Health Monitor
 * Auto-disables browser templates with >20% failure rate in last hour
 * Prevents Reddit meltdowns with calm messaging
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

export interface TemplateHealthStatus {
  domain: string
  failureRate: number
  disabled: boolean
  disabledAt?: string
  message?: string
}

const FAILURE_RATE_THRESHOLD = 0.2 // 20%
const MONITORING_WINDOW_HOURS = 1

/**
 * Check template health for domain
 */
export async function checkTemplateHealth(
  supabase: SupabaseClient,
  domain: string
): Promise<TemplateHealthStatus> {
  const service = createServiceClient()

  // V12.3: Check if already disabled (with auto-enable logic)
  const { data: disabledRecord } = await service
    .from('browser_template_health')
    .select('disabled, disabled_at, failure_count_1h, total_count_1h, last_success_at')
    .eq('domain', domain)
    .maybeSingle()

  if (disabledRecord && (disabledRecord as { disabled: boolean }).disabled) {
    // V12.3: Auto-enable if success rate stable for 1 hour
    const lastSuccessAt = (disabledRecord as { last_success_at?: string }).last_success_at
    if (lastSuccessAt) {
      const hoursSinceSuccess = (Date.now() - new Date(lastSuccessAt).getTime()) / (1000 * 60 * 60)
      const recentFailureRate = (disabledRecord as { total_count_1h?: number }).total_count_1h ?? 0 > 0
        ? ((disabledRecord as { failure_count_1h?: number }).failure_count_1h ?? 0) / ((disabledRecord as { total_count_1h?: number }).total_count_1h ?? 1)
        : 1.0

      // If stable for 1 hour and recent failure rate < 20%, re-enable
      if (hoursSinceSuccess >= 1 && recentFailureRate < 0.2) {
        await service
          .from('browser_template_health')
          .update({
            disabled: false,
            disabled_at: null,
            updated_at: new Date().toISOString(),
          })
          .eq('domain', domain)

        return {
          domain,
          failureRate: recentFailureRate,
          disabled: false,
          disabledAt: undefined,
          message: undefined,
        }
      }
    }

    return {
      domain,
      failureRate: 1.0,
      disabled: true,
      disabledAt: (disabledRecord as { disabled_at?: string }).disabled_at || undefined,
      message: "We're updating this integration to keep it reliable.",
    }
  }

  // Calculate failure rate in last hour
  const oneHourAgo = new Date(Date.now() - MONITORING_WINDOW_HOURS * 60 * 60 * 1000).toISOString()

  const { count: totalCount } = await service
    .from('browser_tasks')
    .select('id', { count: 'exact', head: true })
    .eq('target_system', domain)
    .gte('created_at', oneHourAgo)

  const { count: failureCount } = await service
    .from('browser_tasks')
    .select('id', { count: 'exact', head: true })
    .eq('target_system', domain)
    .eq('status', 'failed')
    .gte('created_at', oneHourAgo)

  const total = totalCount ?? 0
  const failures = failureCount ?? 0
  const failureRate = total > 0 ? failures / total : 0

  // Update health record
  try {
    await service
      .from('browser_template_health')
      .upsert(
        {
          domain,
          failure_count_1h: failures,
          total_count_1h: total,
          disabled: failureRate > FAILURE_RATE_THRESHOLD,
          disabled_at: failureRate > FAILURE_RATE_THRESHOLD ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: 'domain',
        }
      )
  } catch {
    // Ignore if table doesn't exist yet
  }

  if (failureRate > FAILURE_RATE_THRESHOLD) {
    return {
      domain,
      failureRate,
      disabled: true,
      disabledAt: new Date().toISOString(),
      message: "We're updating this integration to keep it reliable.",
    }
  }

  return {
    domain,
    failureRate,
    disabled: false,
  }
}

/**
 * Check if template is disabled
 */
export async function isTemplateDisabled(
  supabase: SupabaseClient,
  domain: string
): Promise<boolean> {
  const service = createServiceClient()

  const { data: health } = await service
    .from('browser_template_health')
    .select('disabled')
    .eq('domain', domain)
    .maybeSingle()

  return (health as { disabled: boolean } | null)?.disabled ?? false
}

/**
 * Get calm message for disabled template
 */
export function getTemplateDisabledMessage(): string {
  return "We're updating this integration to keep it reliable."
}
