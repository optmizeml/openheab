/**
 * V10 — Health Enforcement
 * Set onboarding_strict_mode when first command success < 60%
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { getFirstCommandSuccessRate24h } from '@/lib/metrics/v9-alerts'

const HEALTH_THRESHOLD = 0.6 // 60%

/**
 * Check health and set strict mode if needed
 */
export async function checkHealthAndSetStrictMode(
  supabase: SupabaseClient
): Promise<{ strictMode: boolean; successRate: number }> {
  const service = createServiceClient()
  
  const successRate = await getFirstCommandSuccessRate24h(supabase)
  const strictMode = successRate < HEALTH_THRESHOLD
  
  // Store strict mode flag (would use Redis or similar in production)
  // For now, store in a system config table
  try {
    await service
      .from('system_config')
      .upsert(
        {
          key: 'onboarding_strict_mode',
          value: strictMode ? 'true' : 'false',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'key' }
      )
  } catch {
    // Ignore if table doesn't exist
  }
  
  return {
    strictMode,
    successRate,
  }
}

/**
 * Check if strict mode is enabled
 */
export async function isStrictModeEnabled(supabase: SupabaseClient): Promise<boolean> {
  const service = createServiceClient()
  
  const { data: config } = await service
    .from('system_config')
    .select('value')
    .eq('key', 'onboarding_strict_mode')
    .maybeSingle()
  
  return config?.value === 'true'
}

/**
 * In strict mode: Always suggest connector before clarification
 */
export async function shouldSuggestConnectorFirst(
  supabase: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const strictMode = await isStrictModeEnabled(supabase)
  if (!strictMode) {
    return false
  }
  
  // Check if user has connectors
  const service = createServiceClient()
  const { count } = await service
    .from('org_connections')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'active')
  
  return (count ?? 0) === 0 // Suggest connector if none
}
