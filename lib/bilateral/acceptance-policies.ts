/**
 * BILATERAL TRUST NETWORK — SECTION 2: Mutual state acceptance
 */

import { createClient } from '@/lib/supabase/server'
import type { SubjectType, AutoAcceptAction } from './types'

export async function getAcceptancePolicy(
  organizationId: string,
  subjectType: SubjectType
): Promise<{
  acceptedFromExecutionos: boolean
  minimumConfidence: number
  autoAcceptActions: AutoAcceptAction[]
} | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('state_acceptance_policies')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('subject_type', subjectType)
    .single()

  if (!data) return null
  return {
    acceptedFromExecutionos: !!data.accepted_from_executionos,
    minimumConfidence: parseFloat(data.minimum_confidence ?? 0.85),
    autoAcceptActions: (data.auto_accept_actions ?? []) as AutoAcceptAction[],
  }
}

export async function acceptsVerifiedState(
  organizationId: string,
  subjectType: SubjectType,
  confidence: number,
  action: string
): Promise<boolean> {
  const policy = await getAcceptancePolicy(organizationId, subjectType)
  if (!policy || !policy.acceptedFromExecutionos) return false
  if (confidence < policy.minimumConfidence) return false
  const actionKey = action.replace(/\s/g, '_').toLowerCase()
  const allowed = policy.autoAcceptActions.some(
    (a) => a.toLowerCase() === actionKey || a === 'pay_invoice' && actionKey === 'pay'
  )
  return allowed
}

export async function upsertStateAcceptancePolicy(
  organizationId: string,
  subjectType: SubjectType,
  opts: {
    acceptedFromExecutionos: boolean
    minimumConfidence?: number
    autoAcceptActions?: AutoAcceptAction[]
  }
): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('state_acceptance_policies')
    .upsert(
      {
        organization_id: organizationId,
        subject_type: subjectType,
        minimum_confidence: opts.minimumConfidence ?? 0.85,
        accepted_from_executionos: opts.acceptedFromExecutionos,
        auto_accept_actions: opts.autoAcceptActions ?? [],
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'organization_id,subject_type' }
    )
}
