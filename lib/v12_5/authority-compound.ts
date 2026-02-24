/**
 * V12.5 — Authority Compound Visibility
 * Tracks action_family frequency, authority upgrades, automation count per family.
 * Exposes subtle inline badge "Handled automatically from now on." once per action_family.
 * Does not modify execution, Guardian, or rollout.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

export const AUTHORITY_BADGE_COPY = 'Handled automatically from now on.'

export interface AuthorityCompoundStats {
  action_family_frequency: Record<string, number>
  authority_upgrades_count: number
  automation_count_per_family: Record<string, number>
}

const WINDOW_DAYS = 7

/**
 * Get authority compound stats for an org (no PII).
 */
export async function getAuthorityCompoundStats(
  organizationId: string
): Promise<AuthorityCompoundStats> {
  const service = createServiceClient()
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()

  let executions: Array<{ action_family?: string; status?: string }> = []
  try {
    const result = await service
      .from('execution_events')
      .select('action_family, status')
      .eq('organization_id', organizationId)
      .gte('created_at', since)
      .in('status', ['completed', 'succeeded'])
    executions = result.data ?? []
  } catch {
    executions = []
  }

  const action_family_frequency: Record<string, number> = {}
  for (const e of executions ?? []) {
    const family = (e as { action_family?: string }).action_family ?? 'unknown'
    action_family_frequency[family] = (action_family_frequency[family] ?? 0) + 1
  }

  let authorityUpgrades = 0
  try {
    const result = await service
      .from('authority_magic_shown')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .gte('created_at', since)
    authorityUpgrades = result.count ?? 0
  } catch {
    authorityUpgrades = 0
  }

  let autoGrants: Array<{ action_family: string }> = []
  try {
    const result = await service
      .from('operator_authority_grants')
      .select('action_family')
      .eq('organization_id', organizationId)
      .eq('approval_mode', 'auto')
    autoGrants = result.data ?? []
  } catch {
    autoGrants = []
  }

  const automation_count_per_family: Record<string, number> = {}
  for (const g of autoGrants ?? []) {
    const family = (g as { action_family: string }).action_family
    automation_count_per_family[family] = (automation_count_per_family[family] ?? 0) + 1
  }

  return {
    action_family_frequency,
    authority_upgrades_count: authorityUpgrades ?? 0,
    automation_count_per_family,
  }
}

/**
 * Should we show the inline badge for this action_family? Once per family.
 * When showing, records authority_magic_shown.
 */
export async function shouldShowAuthorityBadge(
  organizationId: string,
  actionFamily: string
): Promise<{ show: boolean; copy: string }> {
  const service = createServiceClient()

  let shown: { id: string } | null = null
  try {
    const result = await service
      .from('authority_magic_shown')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('action_family', actionFamily)
      .maybeSingle()
    shown = result.data
  } catch {
    shown = null
  }

  if (shown) {
    return { show: false, copy: AUTHORITY_BADGE_COPY }
  }

  let grant: { id: string } | null = null
  try {
    const result = await service
      .from('operator_authority_grants')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('action_family', actionFamily)
      .eq('approval_mode', 'auto')
      .maybeSingle()
    grant = result.data
  } catch {
    grant = null
  }

  if (!grant) {
    return { show: false, copy: AUTHORITY_BADGE_COPY }
  }

  try {
    await service
      .from('authority_magic_shown')
      .insert({
        organization_id: organizationId,
        action_family: actionFamily,
      })
  } catch {
    // Ignore if already exists
  }

  try {
    await recordGrowthEvent(service as unknown as SupabaseClient, organizationId, 'authority_magic_shown')
  } catch {
    // Ignore
  }

  return { show: true, copy: AUTHORITY_BADGE_COPY }
}
