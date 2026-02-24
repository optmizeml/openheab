/**
 * V9 — Internal Alert Thresholds
 * Alert if first command success < 60% over 24h
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'

function hashOrgId(orgId: string): string {
  return createHash('sha256').update(orgId).digest('hex').slice(0, 16)
}

/**
 * Get first command success rate (24h rolling)
 */
export async function getFirstCommandSuccessRate24h(
  supabase: SupabaseClient
): Promise<number> {
  const service = createServiceClient()
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
  
  const { data: metrics } = await service
    .from('growth_events')
    .select('event_type')
    .in('event_type', ['first_command_started', 'first_command_success'])
    .gte('created_at', cutoff)
  
  if (!metrics || metrics.length === 0) {
    return 1.0 // Default to 100% if no data
  }
  
  const started = metrics.filter((m) => m.event_type === 'first_command_started').length
  const successful = metrics.filter((m) => m.event_type === 'first_command_success').length
  
  if (started === 0) return 1.0
  
  return successful / started
}

/**
 * Check if first command success rate is below threshold
 */
export async function checkFirstCommandHealth24h(
  supabase: SupabaseClient
): Promise<{ healthy: boolean; rate: number; alert?: string }> {
  const rate = await getFirstCommandSuccessRate24h(supabase)
  const threshold = 0.6 // 60%
  
  if (rate < threshold) {
    return {
      healthy: false,
      rate,
      alert: `First command success rate (${(rate * 100).toFixed(1)}%) is below threshold (${(threshold * 100).toFixed(1)}%)`,
    }
  }
  
  return {
    healthy: true,
    rate,
  }
}

/**
 * Record task blocked reason (bucketed, no PII)
 */
export async function recordTaskBlockedReason(
  supabase: SupabaseClient,
  organizationId: string,
  reason: 'connect_required' | 'continue_on_device' | 'clarify' | 'approval_required' | 'blocked'
): Promise<void> {
  const service = createServiceClient()
  const orgIdHash = hashOrgId(organizationId)
  
  try {
    await service
      .from('growth_events')
      .insert({
        org_id_hash: orgIdHash,
        event_type: 'task_blocked_reason',
        metadata: { reason }, // Bucketed reason, no PII
        created_at: new Date().toISOString(),
      })
  } catch {
    // Silently fail if table doesn't exist yet
  }
}
