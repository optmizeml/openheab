/**
 * ECOSYSTEM CONVERGENCE LAYER — Counterparty Enrollment Pack
 * Auto-generates enrollment pack when two orgs reach threshold.
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Check if enrollment pack should be generated.
 * Threshold:
 * - Both participation_class >= connected
 * - Irreversible settlements >= 10
 * - Contradiction rate < 1%
 */
export async function shouldGenerateEnrollmentPack(params: {
  organizationId: string
  counterpartyOrgId: string
}): Promise<boolean> {
  const supabase = await createClient()
  const { getParticipationClass } = await import('@/lib/gravity/participation')
  
  const [participationA, participationB] = await Promise.all([
    getParticipationClass(params.organizationId),
    getParticipationClass(params.counterpartyOrgId),
  ])
  
  // Both must be at least connected
  const participationOrder: Record<string, number> = {
    native: 3,
    connected: 2,
    unverified: 1,
    adversarial: 0,
  }
  
  if (participationOrder[participationA] < 2 || participationOrder[participationB] < 2) {
    return false
  }
  
  // Count irreversible settlements between these orgs
  const { data: settlements } = await supabase
    .from('settlement_records')
    .select('id, finality_level')
    .or(`org_a_id.eq.${params.organizationId},org_b_id.eq.${params.organizationId}`)
    .or(`org_a_id.eq.${params.counterpartyOrgId},org_b_id.eq.${params.counterpartyOrgId}`)
    .eq('finality_level', 'irreversible')
    .eq('settlement_status', 'settled')
  
  const irreversibleCount = (settlements ?? []).length
  if (irreversibleCount < 10) {
    return false
  }
  
  // Calculate contradiction rate
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
  const { data: intents } = await supabase
    .from('transaction_intents')
    .select('id, reason_code')
    .or(`organization_id.eq.${params.organizationId},organization_id.eq.${params.counterpartyOrgId}`)
    .gte('created_at', thirtyDaysAgo)
  
  const totalIntents = (intents ?? []).length
  const contradictions = (intents ?? []).filter((i: any) => i.reason_code === 'CONTRADICTION').length
  const contradictionRate = totalIntents > 0 ? contradictions / totalIntents : 0
  
  if (contradictionRate >= 0.01) {
    return false
  }
  
  return true
}

/**
 * Generate enrollment pack for counterparty relationship.
 */
export async function generateEnrollmentPack(params: {
  organizationId: string
  counterpartyOrgId: string
}): Promise<{
  required_workflows: string[]
  recommended_gate_mode: boolean
  sse_subscription_sample: string
  replay_bootstrap_instructions: string
  record_linking_instructions: string
}> {
  const supabase = await createClient()
  
  // Get workflows between these orgs
  const { data: workflows } = await supabase
    .from('verified_workflows')
    .select('workflow_name, default_gate_mode')
    .or(`organization_id.eq.${params.organizationId},organization_id.eq.${params.counterpartyOrgId}`)
  
  const requiredWorkflows = [...new Set((workflows ?? []).map((w: any) => w.workflow_name))]
  const recommendedGateMode = (workflows ?? []).some((w: any) => w.default_gate_mode)
  
  const pack = {
    required_workflows: requiredWorkflows,
    recommended_gate_mode: recommendedGateMode,
    sse_subscription_sample: `const unsubscribe = await subscribeStates({
  organizationId: '${params.organizationId}',
  externalSystem: 'your-system',
  subjectTypes: ['invoice', 'subscription'],
  onStateChange: (state) => {
    // Mirror state to your database
    await mirrorState(state)
  },
})`,
    replay_bootstrap_instructions: `// Rebuild your database from ExecutionOS history
const states = await replayStates({
  organizationId: '${params.organizationId}',
  fromTimestamp: new Date('2024-01-01'),
})

for (const state of states) {
  await mirrorState(state)
}`,
    record_linking_instructions: `// Link your local records to ExecutionOS events
await linkLocalRecord({
  executionEventId: 'evt_...',
  organizationId: '${params.organizationId}',
  externalSystem: 'your-system',
  localRecordId: 'local-123',
  recordType: 'invoice',
})`,
  }
  
  // Store enrollment pack
  await supabase.from('enrollment_packs').upsert(
    {
      organization_id: params.organizationId,
      counterparty_org_id: params.counterpartyOrgId,
      payload_json: pack,
      expires_at: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(), // 90 days
    },
    {
      onConflict: 'organization_id,counterparty_org_id',
    }
  )
  
  return pack
}
