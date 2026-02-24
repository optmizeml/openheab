/**
 * RELIANCE ESCALATION — Behavior mode per counterparty relationship.
 * verify → assisted → passive → delegated. No protocol change; software behavior only.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeNetworkStrength, type NetworkStrength } from './edge-engine'
import type { ReliabilityRow } from './temporal-accuracy'

export type BehaviorMode = 'verify' | 'assisted' | 'passive' | 'delegated'

const MODE_ORDER: BehaviorMode[] = ['verify', 'assisted', 'passive', 'delegated']

export function modeRank(mode: BehaviorMode): number {
  const i = MODE_ORDER.indexOf(mode)
  return i < 0 ? 0 : i
}

export function isModeAtLeast(mode: BehaviorMode, min: BehaviorMode): boolean {
  return modeRank(mode) >= modeRank(min)
}

interface EdgeForEval {
  irreversible_count: number
  reliance_count: number
  must_rely_count: number
  conflict_count: number
}

/**
 * Evaluate behavior mode from edge + reliability.
 * verify: default
 * assisted: edge strength >= active
 * passive: edge strength >= dependent AND contradiction_rate < 1%
 * delegated: edge strength >= critical AND temporal_accuracy > 0.97 AND must_rely_count >= 1
 */
export function evaluateBehaviorMode(
  edge: EdgeForEval,
  reliability: ReliabilityRow | null
): BehaviorMode {
  const strength = computeNetworkStrength({
    irreversible_count: edge.irreversible_count ?? 0,
    reliance_count: edge.reliance_count ?? 0,
    must_rely_count: edge.must_rely_count ?? 0,
  })
  const total = (edge.irreversible_count ?? 0) + (edge.reliance_count ?? 0) || 1
  const contradictionRate = (edge.conflict_count ?? 0) / total
  const accuracy = reliability?.accuracy ?? 0

  if (
    strength === 'critical' &&
    accuracy > 0.97 &&
    (edge.must_rely_count ?? 0) >= 1
  ) {
    return 'delegated'
  }
  if (strength === 'dependent' || strength === 'critical') {
    if (contradictionRate < 0.01) return 'passive'
  }
  if (strength === 'active' || strength === 'dependent' || strength === 'critical') {
    return 'assisted'
  }
  return 'verify'
}

/**
 * Get the highest behavior mode for any counterparty of the org (for retry backoff heuristic).
 */
export async function getMaxBehaviorModeForOrg(
  supabase: SupabaseClient,
  orgId: string
): Promise<BehaviorMode> {
  const { data: rows } = await supabase
    .from('network_behavior_modes')
    .select('mode')
    .eq('org_id', orgId)
  if (!rows?.length) return 'verify'
  let maxMode: BehaviorMode = 'verify'
  for (const r of rows as { mode: string }[]) {
    const m = r.mode as BehaviorMode
    if (modeRank(m) > modeRank(maxMode)) maxMode = m
  }
  return maxMode
}

/**
 * Get current behavior mode from DB.
 */
export async function getBehaviorMode(
  supabase: SupabaseClient,
  orgId: string,
  counterpartyFingerprint: string
): Promise<BehaviorMode> {
  const { data } = await supabase
    .from('network_behavior_modes')
    .select('mode')
    .eq('org_id', orgId)
    .eq('counterparty_fingerprint', counterpartyFingerprint)
    .single()
  const mode = (data as any)?.mode
  if (mode && MODE_ORDER.includes(mode as BehaviorMode)) {
    return mode as BehaviorMode
  }
  return 'verify'
}

/**
 * Re-evaluate and update behavior mode. Run on new irreversible event, temporal accuracy update, conflict.
 */
export async function updateBehaviorMode(
  supabase: SupabaseClient,
  orgId: string,
  counterpartyFingerprint: string
): Promise<BehaviorMode> {
  const { data: edge } = await supabase
    .from('network_edges')
    .select('irreversible_count, reliance_count, must_rely_count, conflict_count')
    .eq('org_a_id', orgId)
    .eq('org_b_fingerprint', counterpartyFingerprint)
    .single()

  const { listReliability } = await import('./temporal-accuracy')
  const reliabilityList = await listReliability(supabase, orgId)
  const reliability = reliabilityList.find((r) => r.counterparty === counterpartyFingerprint) ?? null

  const newMode = edge
    ? evaluateBehaviorMode(edge as EdgeForEval, reliability)
    : 'verify'

  const now = new Date().toISOString()
  const { data: existing } = await supabase
    .from('network_behavior_modes')
    .select('mode, upgraded_at')
    .eq('org_id', orgId)
    .eq('counterparty_fingerprint', counterpartyFingerprint)
    .single()

  const prev = existing as { mode?: string; upgraded_at?: string } | null
  const previousMode = prev?.mode as BehaviorMode | undefined
  const upgraded = !previousMode || modeRank(newMode) > modeRank(previousMode)
  const upgradedAt = upgraded ? now : (prev?.upgraded_at ?? now)

  await supabase.from('network_behavior_modes').upsert(
    {
      org_id: orgId,
      counterparty_fingerprint: counterpartyFingerprint,
      mode: newMode,
      upgraded_at: upgradedAt,
      last_evaluated_at: now,
    },
    { onConflict: 'org_id,counterparty_fingerprint' }
  )

  return newMode
}
