/**
 * ExecutionOS v2.2 — Free tier limits. Never block verification.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

const FREE_TIER_SUBJECTS_PER_MONTH = 500
const USAGE_HISTORY_DAYS = 30

function currentMonthKey(): string {
  const d = new Date()
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/**
 * Get current month usage for organization.
 */
export async function getOrganizationUsage(
  supabase: SupabaseClient,
  organizationId: string
): Promise<{ subjects_cleared: number; weighted_volume: number; drift_events: number }> {
  const month = currentMonthKey()
  const { data } = await supabase
    .from('organization_usage')
    .select('subjects_cleared, weighted_volume, drift_events')
    .eq('organization_id', organizationId)
    .eq('month', month)
    .maybeSingle()

  return {
    subjects_cleared: data?.subjects_cleared ?? 0,
    weighted_volume: Number(data?.weighted_volume ?? 0),
    drift_events: data?.drift_events ?? 0,
  }
}

/**
 * Check if organization is within free tier (can receive advanced signals).
 */
export async function isWithinFreeTier(
  supabase: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const { data: features } = await supabase
    .from('organization_features')
    .select('audit_export, economic_weight')
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (features?.audit_export === true) return true
  if (features?.economic_weight === true) return true

  const usage = await getOrganizationUsage(supabase, organizationId)
  return usage.subjects_cleared < FREE_TIER_SUBJECTS_PER_MONTH
}

/**
 * Increment subjects_cleared for current month. Call from clearing when canonical.
 */
export async function incrementSubjectsClearedUsage(
  supabase: SupabaseClient,
  organizationId: string,
  count: number = 1
): Promise<void> {
  const month = currentMonthKey()
  const { data: row } = await supabase
    .from('organization_usage')
    .select('subjects_cleared, weighted_volume, drift_events')
    .eq('organization_id', organizationId)
    .eq('month', month)
    .maybeSingle()

  const subjects_cleared = (row?.subjects_cleared ?? 0) + count
  const weighted_volume = row?.weighted_volume ?? 0
  const drift_events = row?.drift_events ?? 0

  try {
    await supabase
      .from('organization_usage')
      .upsert(
        {
          organization_id: organizationId,
          month,
          subjects_cleared,
          weighted_volume,
          drift_events,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id,month' }
      )
  } catch {}
}

/**
 * Increment drift_events for current month.
 */
export async function incrementDriftEvents(
  supabase: SupabaseClient,
  organizationId: string
): Promise<void> {
  const month = currentMonthKey()
  const { data: row } = await supabase
    .from('organization_usage')
    .select('subjects_cleared, weighted_volume, drift_events')
    .eq('organization_id', organizationId)
    .eq('month', month)
    .maybeSingle()

  const drift_events = (row?.drift_events ?? 0) + 1

  try {
    await supabase
      .from('organization_usage')
      .upsert(
        {
          organization_id: organizationId,
          month,
          subjects_cleared: row?.subjects_cleared ?? 0,
          weighted_volume: row?.weighted_volume ?? 0,
          drift_events,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'organization_id,month' }
      )
  } catch {}
}

/**
 * v3.1: Free tier allows max 3 active autonomous intents (authority_granted + active).
 * Growth/enterprise: unlimited. Do not block clearing or verification.
 */
export const FREE_TIER_ACTIVE_INTENTS = 3

/** v3.4: Free 1 goal, Growth 5 goals, Enterprise unlimited. Never block verification. */
export const FREE_TIER_ACTIVE_GOALS = 1
export const GROWTH_TIER_ACTIVE_GOALS = 5

export async function canActivateAdditionalGoal(
  supabase: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const { data: features } = await supabase
    .from('organization_features')
    .select('audit_export, economic_weight, extended_history, sla_priority')
    .eq('organization_id', organizationId)
    .maybeSingle()
  if (features?.sla_priority === true || features?.extended_history === true) return true
  if (features?.audit_export === true || features?.economic_weight === true) {
    const { count } = await supabase
      .from('operator_goals')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('active', true)
    return (count ?? 0) < GROWTH_TIER_ACTIVE_GOALS
  }
  const { count } = await supabase
    .from('operator_goals')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('active', true)
  return (count ?? 0) < FREE_TIER_ACTIVE_GOALS
}

/**
 * v3.4: Free tier limit applies only to standalone intents (not bound to any goal).
 */
export async function canActivateAdditionalIntent(
  supabase: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const { data: features } = await supabase
    .from('organization_features')
    .select('audit_export, economic_weight')
    .eq('organization_id', organizationId)
    .maybeSingle()
  if (features?.audit_export === true || features?.economic_weight === true) return true

  const { data: goalRows } = await supabase
    .from('operator_goals')
    .select('id')
    .eq('organization_id', organizationId)
  const goalIds = (goalRows ?? []).map((r) => (r as { id: string }).id)
  let boundIntentIds: string[] = []
  if (goalIds.length > 0) {
    const { data: bindings } = await supabase
      .from('goal_bindings')
      .select('intent_id')
      .in('goal_id', goalIds)
    boundIntentIds = (bindings ?? []).map((b) => (b as { intent_id: string }).intent_id)
  }

  const { data: intents } = await supabase
    .from('intents')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('authority_granted', true)
    .eq('active', true)
  const standaloneCount = (intents ?? []).filter((i) => !boundIntentIds.includes((i as { id: string }).id)).length
  return standaloneCount < FREE_TIER_ACTIVE_INTENTS
}

export { FREE_TIER_SUBJECTS_PER_MONTH, USAGE_HISTORY_DAYS }
