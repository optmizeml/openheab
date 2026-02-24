/**
 * Phase 44 — Autopilot mode. Runs only when safe conditions hold; rate-limited.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ProtocolMode } from '@/lib/guardian/types'

export type ExecutionPlane = 'connectors' | 'sidecar' | 'runtime_node'

export interface AutopilotCheckInput {
  guardianMode: ProtocolMode
  assumed: boolean
  reliance: string
  finality: string
  behaviorModeAtLeastPassive: boolean
  intentPending: boolean
  hasScopeBinding: boolean
  plane: ExecutionPlane
}

/**
 * Autopilot runs only when:
 * - guardian normal (or degraded but non-destructive only)
 * - finality not irreversible, reliance not must_rely, assumed false
 * - scope binding exists
 * - behaviorMode >= passive OR intent_pending exists
 */
export function isAutopilotAllowed(input: AutopilotCheckInput): boolean {
  if (input.guardianMode === 'halted' || input.guardianMode === 'unsafe') return false
  if (input.assumed || input.reliance === 'must_rely' || input.finality === 'irreversible') return false
  if (!input.hasScopeBinding) return false
  if (!input.behaviorModeAtLeastPassive && !input.intentPending) return false
  return true
}

/**
 * Get org autopilot policy and current window activity count.
 */
export async function getAutopilotPolicyAndActivity(
  supabase: SupabaseClient,
  orgId: string
): Promise<{ enabled: boolean; planesAllowed: ExecutionPlane[]; maxActionsPerHour: number; currentWindowCount: number }> {
  const { data: policy } = await supabase
    .from('autopilot_policies')
    .select('enabled, planes_allowed, max_actions_per_hour')
    .eq('org_id', orgId)
    .single()
  const enabled = (policy as any)?.enabled ?? false
  const planesAllowed = ((policy as any)?.planes_allowed ?? []) as ExecutionPlane[]
  const maxActionsPerHour = (policy as any)?.max_actions_per_hour ?? 30

  const now = new Date()
  const windowStart = new Date(now)
  windowStart.setMinutes(0, 0, 0)
  const windowStartStr = windowStart.toISOString()
  const { data: activity } = await supabase
    .from('autopilot_activity')
    .select('actions_count')
    .eq('org_id', orgId)
    .eq('window_start', windowStartStr)
    .single()
  const currentWindowCount = (activity as any)?.actions_count ?? 0

  return { enabled, planesAllowed, maxActionsPerHour, currentWindowCount }
}

/**
 * Increment autopilot activity for current hour; returns true if under limit.
 */
export async function incrementAutopilotActivity(
  supabase: SupabaseClient,
  orgId: string
): Promise<{ allowed: boolean; newCount: number }> {
  const { maxActionsPerHour, currentWindowCount } = await getAutopilotPolicyAndActivity(supabase, orgId)
  if (currentWindowCount >= maxActionsPerHour) return { allowed: false, newCount: currentWindowCount }

  const now = new Date()
  const windowStart = new Date(now)
  windowStart.setMinutes(0, 0, 0)
  const windowStartStr = windowStart.toISOString()
  const newCount = currentWindowCount + 1

  const { data: existing } = await supabase
    .from('autopilot_activity')
    .select('id, actions_count')
    .eq('org_id', orgId)
    .eq('window_start', windowStartStr)
    .single()

  if (existing) {
    await supabase
      .from('autopilot_activity')
      .update({ actions_count: newCount })
      .eq('id', (existing as any).id)
  } else {
    await supabase.from('autopilot_activity').insert({
      org_id: orgId,
      window_start: windowStartStr,
      actions_count: newCount,
    })
  }
  return { allowed: true, newCount }
}
