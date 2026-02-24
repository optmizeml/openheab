/**
 * V11 — Health Guard
 * Monitors first command success rate and activates strict mode
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'

const STRICT_MODE_THRESHOLD = 0.92 // V12.3: 92% first command non-dead-end rate (guaranteed)
const ROLLING_WINDOW_HOURS = 24

/**
 * Check health and set strict mode based on first command success rate
 */
export async function checkHealthAndSetStrictMode(
  service: SupabaseClient,
  organizationId: string
): Promise<void> {
  // Calculate first command success rate (24h rolling)
  const since = new Date(Date.now() - ROLLING_WINDOW_HOURS * 60 * 60 * 1000).toISOString()

  const { data: firstCommands } = await service
    .from('growth_events')
    .select('event_type, created_at')
    .eq('org_id_hash', organizationId.slice(0, 16)) // Simplified hash check
    .in('event_type', ['first_command_attempted', 'first_command_success'])
    .gte('created_at', since)

  // V12.1: Calculate first command non-dead-end rate (24h rolling)
  // Non-dead-end = executed, approval_required, connect_required, continue_on_device, clarify, system_selection_required
  // Dead-end = null, empty, error, timeout
  const { data: commandRequests } = await service
    .from('command_requests')
    .select('status, created_at')
    .eq('organization_id', organizationId)
    .gte('created_at', since)
    .order('created_at', { ascending: false })
    .limit(100)

  const totalFirstCommands = commandRequests?.length ?? 0
  const nonDeadEndStatuses = ['executed', 'approval_required', 'connect_required', 'continue_on_device', 'clarify', 'system_selection_required']
  const nonDeadEndCount = commandRequests?.filter((c) => 
    nonDeadEndStatuses.includes((c as { status: string }).status)
  ).length ?? 0

  // V12.2: Count system autodetect and autofill successes
  const { count: autodetectSuccessCount } = await service
    .from('growth_events')
    .select('id', { count: 'exact', head: true })
    .eq('org_id_hash', organizationId.slice(0, 16))
    .eq('event_type', 'system_autodetect_success')
    .gte('created_at', since)

  const { count: autofillSuccessCount } = await service
    .from('growth_events')
    .select('id', { count: 'exact', head: true })
    .eq('org_id_hash', organizationId.slice(0, 16))
    .eq('event_type', 'system_autofill_success')
    .gte('created_at', since)

  // Include autodetect and autofill successes in non-dead-end count
  const adjustedNonDeadEndCount = nonDeadEndCount + (autodetectSuccessCount ?? 0) + (autofillSuccessCount ?? 0)

  const nonDeadEndRate = totalFirstCommands > 0 ? adjustedNonDeadEndCount / totalFirstCommands : 1.0

  // V12.3: Escalation triggers — template failure spike >25%, queue depth >80%
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString()
  let templateTotal = 0
  try {
    const res = await service
      .from('browser_tasks')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', oneHourAgo)
    templateTotal = res.count ?? 0
  } catch {
    // use 0
  }
  let templateFailed = 0
  try {
    const res = await service
      .from('browser_tasks')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'failed')
      .gte('created_at', oneHourAgo)
    templateFailed = res.count ?? 0
  } catch {
    // use 0
  }
  const templateFailureRate = templateTotal > 0 ? templateFailed / templateTotal : 0

  const MAX_QUEUE = 100
  let queueDepth = 0
  try {
    const res = await service
      .from('execution_jobs_v6')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'queued')
    queueDepth = res.count ?? 0
  } catch {
    // use 0
  }
  const queueCapacityPercent = queueDepth / MAX_QUEUE

  const strictModeEnabled =
    nonDeadEndRate < STRICT_MODE_THRESHOLD ||
    templateFailureRate > 0.25 ||
    queueCapacityPercent >= 0.8

  try {
    await service
      .from('system_config')
      .upsert({
        key: `onboarding_strict_mode_${organizationId}`,
        value: strictModeEnabled ? 'true' : 'false',
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' })
  } catch {
    // Best-effort; ignore
  }
}

/**
 * Check if strict mode is enabled
 */
export async function isStrictModeEnabled(
  service: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const { isInfluencerMode } = await import('@/lib/v13/influencer-mode')
  if (isInfluencerMode()) return false

  const { data: config } = await service
    .from('system_config')
    .select('value')
    .eq('key', `onboarding_strict_mode_${organizationId}`)
    .maybeSingle()

  return config?.value === 'true'
}

/**
 * Check if connector should be suggested first (strict mode + no connectors)
 */
export async function shouldSuggestConnectorFirst(
  service: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const strictMode = await isStrictModeEnabled(service, organizationId)
  if (!strictMode) return false

  const { count: connectorCount } = await service
    .from('org_connections')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'active')

  return (connectorCount ?? 0) === 0
}
