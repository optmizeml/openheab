/**
 * COORDINATION GRAVITY LAYER — Participation Classification
 * Classifies organizations as native, connected, unverified, or adversarial.
 */

import { createClient } from '@/lib/supabase/server'

export type ParticipationClass = 'native' | 'connected' | 'unverified' | 'adversarial'

/**
 * SECTION 1: Classify organization participation level.
 */
export async function classifyParticipation(organizationId: string): Promise<ParticipationClass> {
  const supabase = await createClient()
  
  // Check existing classification
  const { data: existing } = await supabase
    .from('participation_classes')
    .select('participant_class, expires_at')
    .eq('organization_id', organizationId)
    .single()
  
  if (existing && (!existing.expires_at || new Date(existing.expires_at) > new Date())) {
    return (existing as any).participant_class as ParticipationClass
  }
  
  // Classify based on behavior
  const classification = await computeParticipationClass(organizationId)
  
  // Store classification
  await supabase
    .from('participation_classes')
    .upsert({
      organization_id: organizationId,
      participant_class: classification.class,
      classification_reason: classification.reason,
      classification_basis: classification.basis,
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 day TTL
    }, {
      onConflict: 'organization_id',
    })
  
  return classification.class
}

async function computeParticipationClass(organizationId: string): Promise<{
  class: ParticipationClass
  reason: string
  basis: Record<string, unknown>
}> {
  const supabase = await createClient()
  
  // Check if organization derives state from ExecutionOS (native)
  const { data: derivedStates } = await supabase
    .from('derived_states')
    .select('id')
    .eq('organization_id', organizationId)
    .limit(1)
  
  const hasDerivedStates = (derivedStates?.length ?? 0) > 0
  
  // Check if organization has passive mode workflows (native)
  const { data: passiveWorkflows } = await supabase
    .from('operational_preferences')
    .select('id')
    .eq('system_mode', 'passive')
    .limit(1)
  
  const hasPassiveMode = (passiveWorkflows?.length ?? 0) > 0
  
  // Check contradiction rate (adversarial)
  const { data: contradictions } = await supabase
    .from('transaction_intents')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('reason_code', 'CONTRADICTION')
    .gte('decision_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
  
  const contradictionCount = contradictions?.length ?? 0
  
  // Check if organization verifies with ExecutionOS (connected)
  const { data: verifications } = await supabase
    .from('transaction_intents')
    .select('id')
    .eq('organization_id', organizationId)
    .gte('decision_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
    .limit(10)
  
  const hasVerifications = (verifications?.length ?? 0) > 0
  
  // Classify
  if (hasDerivedStates || hasPassiveMode) {
    return {
      class: 'native',
      reason: 'Organization derives state from ExecutionOS or uses passive mode',
      basis: { hasDerivedStates, hasPassiveMode },
    }
  }
  
  if (contradictionCount > 5) {
    return {
      class: 'adversarial',
      reason: `High contradiction rate: ${contradictionCount} contradictions in 30 days`,
      basis: { contradictionCount },
    }
  }
  
  if (hasVerifications) {
    return {
      class: 'connected',
      reason: 'Organization verifies actions with ExecutionOS',
      basis: { verificationCount: verifications?.length ?? 0 },
    }
  }
  
  return {
    class: 'unverified',
    reason: 'No ExecutionOS integration detected',
    basis: {},
  }
}

/**
 * SECTION 1: Get participation class for organization.
 */
export async function getParticipationClass(organizationId: string | null | undefined): Promise<ParticipationClass> {
  if (!organizationId) return 'unverified'
  return await classifyParticipation(organizationId)
}
