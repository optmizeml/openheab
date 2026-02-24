/**
 * OPERATIONAL EXPECTATION ENGINE — Passive Execution Mode
 * External systems may pre-apply reversible changes when safe_to_prepare = true
 */

import { createClient } from '@/lib/supabase/server'
import { isSafeToPrepare } from './accuracy'

/**
 * Record a preparation event (system acting before realization).
 */
export async function recordPreparationEvent(params: {
  expectedStateId: string
  organizationId: string
  externalSystem: string
  preparationAction: string
  preparationState: Record<string, unknown>
}): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  
  // Verify expected state exists and is safe to prepare
  const { data: expectedState } = await supabase
    .from('expected_states')
    .select('*')
    .eq('id', params.expectedStateId)
    .single()
  
  if (!expectedState) {
    return { success: false, error: 'Expected state not found' }
  }
  
  const exp = expectedState as any
  
  // Check if safe to prepare
  const safe = await isSafeToPrepare({
    organizationId: params.organizationId,
    confidence: parseFloat(exp.confidence),
  })
  
  if (!safe) {
    return { success: false, error: 'Not safe to prepare. Confidence or accuracy too low.' }
  }
  
  // Record preparation event
  await supabase.from('preparation_events').insert({
    expected_state_id: params.expectedStateId,
    organization_id: params.organizationId,
    external_system: params.externalSystem,
    preparation_action: params.preparationAction,
    preparation_state: params.preparationState,
    status: 'prepared',
  })
  
  return { success: true }
}

/**
 * Mark preparation as realized when expected state is realized.
 */
export async function markPreparationRealized(params: {
  expectedStateId: string
  realizationEventId: string
  settlementId?: string
}): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('preparation_events')
    .update({
      status: 'realized',
      realized_at: new Date().toISOString(),
      settlement_id: params.settlementId ?? null,
    })
    .eq('expected_state_id', params.expectedStateId)
    .eq('status', 'prepared')
}
