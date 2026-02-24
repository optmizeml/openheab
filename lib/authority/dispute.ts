/**
 * ECONOMIC LOCK-IN LAYER — SECTION 5: Dispute Protection
 * When ExecutionOS previously allowed action but later contradicts → create dispute_resolution_cases.
 */

import { createClient } from '@/lib/supabase/server'

export interface CreateDisputeInput {
  organizationId: string
  transactionIntentId?: string
  authoritativeStateId?: string
  originalDecision: string
  contradictionReason: string
  remediationSteps?: string[]
}

export async function createDisputeResolutionCase(input: CreateDisputeInput): Promise<string> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('dispute_resolution_cases')
    .insert({
      organization_id: input.organizationId,
      transaction_intent_id: input.transactionIntentId ?? null,
      authoritative_state_id: input.authoritativeStateId ?? null,
      original_decision: input.originalDecision,
      contradiction_reason: input.contradictionReason,
      remediation_steps: input.remediationSteps ?? [],
      liability_status: 'open',
    })
    .select('id')
    .single()

  return (data as any)?.id ?? ''
}

export async function updateDisputeStatus(
  disputeId: string,
  liabilityStatus: 'open' | 'acknowledged' | 'resolved' | 'escalated'
): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('dispute_resolution_cases')
    .update({ liability_status: liabilityStatus, updated_at: new Date().toISOString() })
    .eq('id', disputeId)
}
