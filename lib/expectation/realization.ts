/**
 * OPERATIONAL EXPECTATION ENGINE — Expectation Realization Tracker
 * Tracks when expected states are realized or diverge.
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Check if authoritative state change matches an expected state.
 * Called when authoritative state changes.
 */
export async function trackExpectationRealization(params: {
  subjectType: string
  subjectFingerprint: string
  actualState: string
  realizationEventId?: string
  organizationId?: string
}): Promise<void> {
  const supabase = await createClient()
  
  // Find matching expected states
  const { data: expectedStates } = await supabase
    .from('expected_states')
    .select('*')
    .eq('subject_type', params.subjectType)
    .eq('subject_fingerprint', params.subjectFingerprint)
    .eq('invalidated', false)
    .lte('expected_at', new Date().toISOString())
    .order('expected_at', { ascending: false })
    .limit(10)
  
  if (!expectedStates || expectedStates.length === 0) {
    return
  }
  
  for (const expected of expectedStates) {
    const exp = expected as any
    const expectedTime = new Date(exp.expected_at).getTime()
    const actualTime = Date.now()
    const delaySeconds = Math.floor((actualTime - expectedTime) / 1000)
    
    // Check if prediction matches
    const matches = exp.predicted_state === params.actualState
    
    if (matches) {
      // Realized
      await supabase.from('expectation_outcomes').insert({
        expected_state_id: exp.id,
        outcome: 'realized',
        actual_state: params.actualState,
        delay_seconds: delaySeconds,
        confidence_error: Math.abs(exp.confidence - 1.0),
      })
      
      // Mark expected state as realized
      await supabase
        .from('expected_states')
        .update({
          invalidated: true,
          realization_event_id: params.realizationEventId ?? null,
        })
        .eq('id', exp.id)
      
      // Update organization accuracy
      await updateOrganizationAccuracy(exp.organization_id, 'realized')
    } else {
      // Diverged
      await supabase.from('expectation_outcomes').insert({
        expected_state_id: exp.id,
        outcome: 'diverged',
        actual_state: params.actualState,
        delay_seconds: delaySeconds,
        confidence_error: Math.abs(exp.confidence - 0.0),
      })
      
      // Mark expected state as invalidated
      await supabase
        .from('expected_states')
        .update({
          invalidated: true,
        })
        .eq('id', exp.id)
      
      // Update organization accuracy
      await updateOrganizationAccuracy(exp.organization_id, 'diverged')
      
      // Trigger remediation if safe_to_prepare was true
      await handleDivergedPrediction(exp.id, params.actualState)
    }
  }
}

/**
 * Update organization expectation accuracy.
 */
async function updateOrganizationAccuracy(organizationId: string | null, outcome: 'realized' | 'diverged' | 'cancelled'): Promise<void> {
  if (!organizationId) return
  
  const supabase = await createClient()
  
  // Get current accuracy record
  const { data: accuracy } = await supabase
    .from('organization_expectation_accuracy')
    .select('*')
    .eq('organization_id', organizationId)
    .single()
  
  if (!accuracy) {
    // Initialize
    await supabase.from('organization_expectation_accuracy').insert({
      organization_id: organizationId,
      rolling_accuracy: 1.0,
      last_7d: 1.0,
      last_30d: 1.0,
      total_expectations: 1,
      realized_count: outcome === 'realized' ? 1 : 0,
      diverged_count: outcome === 'diverged' ? 1 : 0,
      cancelled_count: outcome === 'cancelled' ? 1 : 0,
    })
    return
  }
  
  const acc = accuracy as any
  const total = acc.total_expectations + 1
  const realized = acc.realized_count + (outcome === 'realized' ? 1 : 0)
  const diverged = acc.diverged_count + (outcome === 'diverged' ? 1 : 0)
  const cancelled = acc.cancelled_count + (outcome === 'cancelled' ? 1 : 0)
  
  const rollingAccuracy = realized / total
  
  // Calculate 7d and 30d accuracy
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  
  const { data: outcomes7d } = await supabase
    .from('expectation_outcomes')
    .select('outcome')
    .eq('outcome', 'realized')
    .gte('measured_at', sevenDaysAgo.toISOString())
    .in('expected_state_id', await getExpectedStateIdsForOrg(organizationId))
  
  const { data: outcomes30d } = await supabase
    .from('expectation_outcomes')
    .select('outcome')
    .eq('outcome', 'realized')
    .gte('measured_at', thirtyDaysAgo.toISOString())
    .in('expected_state_id', await getExpectedStateIdsForOrg(organizationId))
  
  const total7d = (outcomes7d?.length ?? 0) + (outcome === 'realized' ? 1 : 0)
  const realized7d = (outcomes7d?.length ?? 0) + (outcome === 'realized' ? 1 : 0)
  const accuracy7d = total7d > 0 ? realized7d / total7d : 1.0
  
  const total30d = (outcomes30d?.length ?? 0) + (outcome === 'realized' ? 1 : 0)
  const realized30d = (outcomes30d?.length ?? 0) + (outcome === 'realized' ? 1 : 0)
  const accuracy30d = total30d > 0 ? realized30d / total30d : 1.0
  
  await supabase
    .from('organization_expectation_accuracy')
    .update({
      rolling_accuracy: rollingAccuracy,
      last_7d: accuracy7d,
      last_30d: accuracy30d,
      total_expectations: total,
      realized_count: realized,
      diverged_count: diverged,
      cancelled_count: cancelled,
      last_updated: new Date().toISOString(),
    })
    .eq('organization_id', organizationId)
}

async function getExpectedStateIdsForOrg(organizationId: string): Promise<string[]> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('expected_states')
    .select('id')
    .eq('organization_id', organizationId)
  
  return (data ?? []).map((d: any) => d.id)
}

/**
 * Handle diverged prediction - trigger remediation if safe_to_prepare was true.
 */
async function handleDivergedPrediction(expectedStateId: string, actualState: string): Promise<void> {
  const supabase = await createClient()
  
  // Check if any preparation events exist for this expected state
  const { data: preparations } = await supabase
    .from('preparation_events')
    .select('*')
    .eq('expected_state_id', expectedStateId)
    .eq('status', 'prepared')
  
  if (!preparations || preparations.length === 0) {
    return
  }
  
  // Mark preparations as diverged
  for (const prep of preparations) {
    const p = prep as any
    
    await supabase
      .from('preparation_events')
      .update({
        status: 'diverged',
        reverted_at: new Date().toISOString(),
      })
      .eq('id', p.id)
    
    // Trigger auto remediation
    await triggerAutoRemediation({
      preparationEventId: p.id,
      expectedStateId,
      actualState,
      organizationId: p.organization_id,
      externalSystem: p.external_system,
      preparationAction: p.preparation_action,
      preparationState: p.preparation_state,
    })
  }
}

/**
 * Trigger auto remediation for diverged prediction.
 */
async function triggerAutoRemediation(params: {
  preparationEventId: string
  expectedStateId: string
  actualState: string
  organizationId: string
  externalSystem: string
  preparationAction: string
  preparationState: any
}): Promise<void> {
  // Create settlement for remediation
  const supabase = await createClient()
  
  // Create liability claim
  await supabase.from('liability_claims').insert({
    organization_id: params.organizationId,
    claim_type: 'expectation_divergence',
    claim_reason: `Expected state diverged. Prediction was incorrect. Auto-remediation required.`,
    subject_type: 'preparation_event',
    subject_fingerprint: params.preparationEventId,
    status: 'pending',
  })
  
  // Create settlement for remediation cost
  // In production, this would trigger actual remediation workflow
  console.log('[Expectation] Auto remediation triggered for diverged prediction', params)
}
