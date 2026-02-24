/**
 * PHASE 1: Responsibility Contract Engine
 * 
 * Every EXECUTE request creates a Responsibility Contract that defines:
 * - Objective (what "done" means)
 * - Authority scopes (what can be done)
 * - Budget caps (money/time/risk limits)
 * - Verification plan (how to confirm done)
 * - Persistence (one-off vs ongoing)
 * 
 * Contracts drive execution and verification loops.
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export interface ResponsibilityContract {
  id?: string
  responsibilityId: string
  userId: string
  objective: string
  authorityScopes: string[] // e.g., ["email_send", "calendar_write", "crm_read"]
  budgetCaps: {
    money?: number
    time?: string // e.g., "1 week", "2 days"
    risk?: 'low' | 'medium' | 'high'
  }
  verificationPlan: {
    method: 'self' | 'system' | 'user' | 'third_party'
    criteria: string[] // What to check
    frequency?: string // How often to check
  }
  persistence: 'once' | 'ongoing' | 'recurring'
  targetCompletionDate?: string
  checkInFrequency?: string
  status: 'active' | 'completed' | 'failed' | 'cancelled'
  verifiedAt?: string
  verifiedBy?: 'system' | 'user' | 'third_party'
}

export interface ResponsibilityKPI {
  id?: string
  responsibilityId: string
  contractId?: string
  userId: string
  kpiKey: string
  targetValue?: number
  currentValue: number
  unit?: string
  lastCheckedAt?: string
}

export interface ResponsibilityEvent {
  id?: string
  responsibilityId: string
  contractId?: string
  userId: string
  eventType: 'action_taken' | 'verification_check' | 'kpi_updated' | 'state_changed'
  eventData: Record<string, any>
  proofId?: string
  proofType?: 'execution_action' | 'browser_snapshot' | 'api_response' | 'user_confirmation'
  proofUrl?: string
  verified: boolean
  verifiedAt?: string
}

/**
 * Generate a Responsibility Contract from an EXECUTE request
 */
export async function generateResponsibilityContract(
  userId: string,
  responsibilityId: string,
  intentText: string,
  routerOutput: any,
  plan?: any
): Promise<ResponsibilityContract> {
  const openai = getOpenAIClient()
  
  // Extract objective from intent
  const objective = intentText
  
  // Determine authority scopes from plan steps
  const authorityScopes: string[] = []
  if (plan?.steps) {
    for (const step of plan.steps) {
      const capability = step.action?.type || ''
      if (capability.includes('email')) authorityScopes.push('email_send')
      if (capability.includes('calendar')) authorityScopes.push('calendar_write')
      if (capability.includes('crm') || capability.includes('hubspot')) authorityScopes.push('crm_read', 'crm_write')
      if (capability.includes('browser')) authorityScopes.push('web_operator')
      if (capability.includes('social')) authorityScopes.push('social_post')
    }
  }
  
  // Remove duplicates
  const uniqueScopes = [...new Set(authorityScopes)]
  
  // Generate verification plan using LLM
  const verificationPrompt = `Generate a verification plan for this objective:

Objective: "${objective}"
Domain: ${routerOutput.domain || 'other'}
Steps planned: ${plan?.steps?.length || 0}

Return JSON:
{
  "method": "self" | "system" | "user" | "third_party",
  "criteria": ["criterion1", "criterion2"],
  "frequency": "daily" | "weekly" | "on_completion" (optional)
}`

  let verificationPlan = {
    method: 'system' as const,
    criteria: ['Action completed', 'Proof captured'],
    frequency: 'on_completion' as const,
  }
  
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a verification plan generator. Be specific about how to verify completion.',
        },
        { role: 'user', content: verificationPrompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })
    
    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    if (result.method && result.criteria) {
      verificationPlan = result
    }
  } catch (error) {
    console.warn('Verification plan generation failed, using default:', error)
  }
  
  // Determine persistence from cadence
  const persistence: 'once' | 'ongoing' | 'recurring' = 
    routerOutput.cadence === 'forever' ? 'ongoing' :
    routerOutput.cadence && routerOutput.cadence !== 'once' ? 'recurring' :
    'once'
  
  const contract: ResponsibilityContract = {
    responsibilityId,
    userId,
    objective,
    authorityScopes: uniqueScopes,
    budgetCaps: {},
    verificationPlan,
    persistence,
    status: 'active',
  }
  
  return contract
}

/**
 * Store a Responsibility Contract
 */
export async function storeResponsibilityContract(
  contract: ResponsibilityContract
): Promise<string> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('responsibility_contracts')
    .insert({
      responsibility_id: contract.responsibilityId,
      user_id: contract.userId,
      objective: contract.objective,
      authority_scopes: contract.authorityScopes,
      budget_caps: contract.budgetCaps,
      verification_plan: contract.verificationPlan,
      persistence: contract.persistence,
      target_completion_date: contract.targetCompletionDate,
      check_in_frequency: contract.checkInFrequency,
      status: contract.status,
    })
    .select('id')
    .single()
  
  if (error) {
    throw new Error(`Failed to store contract: ${error.message}`)
  }
  
  return data.id
}

/**
 * Create KPIs for a contract
 */
export async function createContractKPIs(
  contractId: string,
  responsibilityId: string,
  userId: string,
  kpis: Array<{ key: string; target?: number; unit?: string }>
): Promise<void> {
  const supabase = await createClient()
  
  const kpiRecords = kpis.map(kpi => ({
    responsibility_id: responsibilityId,
    contract_id: contractId,
    user_id: userId,
    kpi_key: kpi.key,
    target_value: kpi.target,
    current_value: 0,
    unit: kpi.unit,
  }))
  
  const { error } = await supabase
    .from('responsibility_kpis')
    .insert(kpiRecords)
  
  if (error) {
    throw new Error(`Failed to create KPIs: ${error.message}`)
  }
}

/**
 * Record a Responsibility Event with proof
 */
export async function recordResponsibilityEvent(
  event: Omit<ResponsibilityEvent, 'id' | 'verified' | 'verifiedAt'>
): Promise<string> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('responsibility_events')
    .insert({
      responsibility_id: event.responsibilityId,
      contract_id: event.contractId,
      user_id: event.userId,
      event_type: event.eventType,
      event_data: event.eventData,
      proof_id: event.proofId,
      proof_type: event.proofType,
      proof_url: event.proofUrl,
      verified: false,
    })
    .select('id')
    .single()
  
  if (error) {
    throw new Error(`Failed to record event: ${error.message}`)
  }
  
  return data.id
}

/**
 * Update KPI value
 */
export async function updateKPI(
  responsibilityId: string,
  kpiKey: string,
  value: number
): Promise<void> {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from('responsibility_kpis')
    .update({
      current_value: value,
      last_checked_at: new Date().toISOString(),
      last_updated_at: new Date().toISOString(),
    })
    .eq('responsibility_id', responsibilityId)
    .eq('kpi_key', kpiKey)
  
  if (error) {
    throw new Error(`Failed to update KPI: ${error.message}`)
  }
}

/**
 * Verify a contract as completed
 */
export async function verifyContract(
  contractId: string,
  verifiedBy: 'system' | 'user' | 'third_party' = 'system'
): Promise<void> {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from('responsibility_contracts')
    .update({
      status: 'completed',
      verified_at: new Date().toISOString(),
      verified_by: verifiedBy,
    })
    .eq('id', contractId)
  
  if (error) {
    throw new Error(`Failed to verify contract: ${error.message}`)
  }
}
