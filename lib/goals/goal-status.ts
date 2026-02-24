/**
 * ExecutionOS v3.4 — Goal state from child intents. aligned | repairing | awaiting_approval | fulfilled.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { computeIntentState } from '@/lib/operator/operator-state'
import type { OperatorIntentState } from '@/lib/operator/operator-state'

export type GoalState = 'aligned' | 'repairing' | 'awaiting_approval' | 'fulfilled'

export interface GoalStatusRow {
  goal_id: string
  goal_type: string
  state: GoalState
  stability_score: number
  life_area_name: string
  description?: string
  created_via_observer?: boolean
}

/**
 * Aggregate child intent states into goal state. Deterministic.
 */
function aggregateGoalState(childStates: OperatorIntentState[]): GoalState {
  if (childStates.length === 0) return 'fulfilled'
  if (childStates.some((s) => s === 'repairing' || s === 'awaiting_reauth')) return 'repairing'
  if (childStates.some((s) => s === 'awaiting_approval' || s === 'paused')) return 'awaiting_approval'
  if (childStates.every((s) => s === 'fulfilled')) return 'fulfilled'
  return 'aligned'
}

/**
 * Compute status for active goals: state, stability_score, life_area_name.
 */
export async function getGoalsStatusForOrg(
  supabase: SupabaseClient,
  organizationId: string
): Promise<GoalStatusRow[]> {
  const { data: goals } = await supabase
    .from('operator_goals')
    .select('id, goal_type, description, life_area_id, created_via_observer')
    .eq('organization_id', organizationId)
    .eq('active', true)
    .order('updated_at', { ascending: false })
    .limit(50)

  if (!goals?.length) return []

  const lifeAreaIds = [...new Set((goals as { life_area_id: string }[]).map((g) => g.life_area_id))]
  const { data: lifeAreas } = await supabase
    .from('life_areas')
    .select('id, name')
    .in('id', lifeAreaIds)
  const lifeAreaNameById = new Map((lifeAreas ?? []).map((r) => [(r as { id: string }).id, (r as { name: string }).name]))

  const out: GoalStatusRow[] = []
  for (const goal of goals as { id: string; goal_type: string; description: string; life_area_id: string; created_via_observer?: boolean }[]) {
    const { data: bindings } = await supabase
      .from('goal_bindings')
      .select('intent_id')
      .eq('goal_id', goal.id)
    const intentIds = (bindings ?? []).map((b) => (b as { intent_id: string }).intent_id)
    if (intentIds.length === 0) {
      out.push({
        goal_id: goal.id,
        goal_type: goal.goal_type,
        state: 'fulfilled',
        stability_score: 0,
        life_area_name: lifeAreaNameById.get(goal.life_area_id) ?? 'Work',
        description: goal.description,
        created_via_observer: goal.created_via_observer,
      })
      continue
    }

    const { data: intents } = await supabase
      .from('intents')
      .select('id, organization_id, subject_hash, subject_type, subject_fingerprint, active, authority_granted')
      .in('id', intentIds)
    const intentList = (intents ?? []) as Array<{
      id: string
      organization_id: string
      subject_hash: string
      subject_type: string
      subject_fingerprint: string
      active: boolean
      authority_granted: boolean
    }>

    const childStates: OperatorIntentState[] = []
    let stabilitySum = 0
    for (const intent of intentList) {
      const status = await computeIntentState(supabase, intent, {})
      childStates.push(status.state)
      stabilitySum += status.stability_score
    }
    const stability_score = intentList.length ? Math.round((stabilitySum / intentList.length) * 100) / 100 : 0

    out.push({
      goal_id: goal.id,
      goal_type: goal.goal_type,
      state: aggregateGoalState(childStates),
      stability_score,
      life_area_name: lifeAreaNameById.get(goal.life_area_id) ?? 'Work',
      description: goal.description,
      created_via_observer: goal.created_via_observer,
    })
  }
  return out
}
