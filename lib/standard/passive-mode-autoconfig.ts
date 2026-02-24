/**
 * DEFAULT DEPENDENCY LAYER — Passive Mode Autoconfig
 * 
 * SECTION 4: Automatically recommend passive mode when system repeatedly mirrors irreversible states.
 * 
 * Criteria:
 * - > 20 irreversible states mirrored
 * - > 0 counterfactual executions
 */

import { createClient } from '@/lib/supabase/server'
import type { OperationalState } from './state-primitive'

export interface PassiveModeRecommendation {
  recommendPassive: boolean
  irreversibleStatesMirrored: number
  counterfactualExecutions: number
  confidence: 'high' | 'medium' | 'low'
  reason: string
}

/**
 * SECTION 4: Check if system should be recommended for passive mode.
 * 
 * Returns recommendation with header value.
 */
export async function checkPassiveModeRecommendation(params: {
  organizationId: string
  externalSystem: string
}): Promise<PassiveModeRecommendation> {
  const supabase = await createClient()
  const { organizationId, externalSystem } = params

  // Count irreversible states mirrored (from derived_states)
  const { data: irreversibleStates } = await supabase
    .from('derived_states')
    .select('id', { count: 'exact' })
    .eq('organization_id', organizationId)
    .eq('external_system', externalSystem)
    .eq('finality_level', 'irreversible')
  
  const irreversibleStatesMirrored = irreversibleStates?.length ?? 0

  // Count counterfactual executions (violations where system executed despite assumed state)
  const { data: counterfactualViolations } = await supabase
    .from('operational_violations')
    .select('id', { count: 'exact' })
    .eq('organization_id', organizationId)
    .eq('external_system', externalSystem)
    .eq('violation_type', 'counterfactual_execution')
  
  const counterfactualExecutions = counterfactualViolations?.length ?? 0

  // Check if system has any redundant execution violations (executing when assumed=true)
  const { data: redundantViolations } = await supabase
    .from('operational_violations')
    .select('id', { count: 'exact' })
    .eq('organization_id', organizationId)
    .eq('external_system', externalSystem)
    .eq('violation_type', 'redundant_execution')
  
  const redundantExecutions = redundantViolations?.length ?? 0

  // Criteria for passive mode recommendation
  const hasEnoughIrreversibleStates = irreversibleStatesMirrored > 20
  const hasNoCounterfactualExecutions = counterfactualExecutions === 0
  const hasNoRedundantExecutions = redundantExecutions === 0

  let recommendPassive = false
  let confidence: 'high' | 'medium' | 'low' = 'low'
  let reason = ''

  if (hasEnoughIrreversibleStates && hasNoCounterfactualExecutions && hasNoRedundantExecutions) {
    recommendPassive = true
    confidence = 'high'
    reason = `System has mirrored ${irreversibleStatesMirrored} irreversible states with zero counterfactual or redundant executions. System is already operating in passive mode effectively.`
  } else if (hasEnoughIrreversibleStates && (counterfactualExecutions === 0 || redundantExecutions === 0)) {
    recommendPassive = true
    confidence = 'medium'
    reason = `System has mirrored ${irreversibleStatesMirrored} irreversible states. Consider passive mode to eliminate remaining execution violations.`
  } else if (hasEnoughIrreversibleStates) {
    recommendPassive = true
    confidence = 'low'
    reason = `System has mirrored ${irreversibleStatesMirrored} irreversible states but has ${counterfactualExecutions + redundantExecutions} execution violations. Passive mode would eliminate these.`
  } else {
    recommendPassive = false
    reason = `System has mirrored ${irreversibleStatesMirrored} irreversible states. Need >20 for passive mode recommendation.`
  }

  return {
    recommendPassive,
    irreversibleStatesMirrored,
    counterfactualExecutions,
    confidence,
    reason,
  }
}

/**
 * Get header value for passive mode recommendation.
 */
export function getPassiveModeHeader(recommendation: PassiveModeRecommendation): string {
  return recommendation.recommendPassive ? 'true' : 'false'
}

/**
 * Track that a state was mirrored (call this when external system applies OperationalState).
 */
export async function trackStateMirrored(params: {
  organizationId: string
  externalSystem: string
  state: OperationalState
}): Promise<void> {
  const supabase = await createClient()
  const { organizationId, externalSystem, state } = params

  // Only track irreversible states for passive mode recommendation
  if (state.finality !== 'irreversible') {
    return
  }

  // Upsert derived state record (this tracks mirroring)
  await supabase
    .from('derived_states')
    .upsert({
      organization_id: organizationId,
      external_system: externalSystem,
      subject_type: state.subject.type,
      subject_fingerprint: state.subject.fingerprint,
      derived_state: state.state,
      finality_level: state.finality,
      assumed_state: state.assumed,
      authority_stage: state.authority_stage,
      canonical: state.canonical,
      effective_at: state.effective_at,
      authoritative_proof: state.proof,
    }, {
      onConflict: 'organization_id,external_system,subject_type,subject_fingerprint,derived_state',
    })
    .select()
}
