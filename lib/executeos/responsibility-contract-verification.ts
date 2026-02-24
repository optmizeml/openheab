/**
 * PHASE 1: Outcome Verification Loop
 * 
 * After execution, automatically check if objective achieved.
 * If not: change strategy (channel escalation / alternative path)
 * If blocked: ask ONE clarifying question with chips
 * Continue until done or STOP
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'
import { ResponsibilityContract, ResponsibilityKPI, recordResponsibilityEvent, updateKPI, verifyContract } from './responsibility-contracts'

export interface VerificationResult {
  verified: boolean
  method: 'self' | 'system' | 'user' | 'third_party'
  evidence: string[]
  confidence: number
  needsClarification: boolean
  clarificationQuestion?: string
  clarificationOptions?: Array<{ label: string; value: string }>
  nextAction?: string
}

/**
 * Verify if a responsibility contract objective has been achieved
 */
export async function verifyContractOutcome(
  contractId: string,
  responsibilityId: string,
  userId: string
): Promise<VerificationResult> {
  const supabase = await createClient()
  
  // Get contract
  const { data: contract, error: contractError } = await supabase
    .from('responsibility_contracts')
    .select('*')
    .eq('id', contractId)
    .single()
  
  if (contractError || !contract) {
    return {
      verified: false,
      method: 'system',
      evidence: [],
      confidence: 0,
      needsClarification: false,
    }
  }
  
  const contractData = contract as any
  
  // Get KPIs
  const { data: kpis } = await supabase
    .from('responsibility_kpis')
    .select('*')
    .eq('contract_id', contractId)
  
  // Get recent events
  const { data: events } = await supabase
    .from('responsibility_events')
    .select('*')
    .eq('contract_id', contractId)
    .order('created_at', { ascending: false })
    .limit(50)
  
  // Verify based on verification plan method
  const verificationPlan = contractData.verification_plan || {}
  const method = verificationPlan.method || 'system'
  
  switch (method) {
    case 'self':
      // Self-verifiable: Check if artifacts/content were produced
      return verifySelfVerifiable(contractData, events || [])
    
    case 'system':
      // System-verifiable: Check execution events and proofs
      return verifySystemVerifiable(contractData, events || [], kpis || [])
    
    case 'user':
      // User-verifiable: Ask user to confirm
      return {
        verified: false,
        method: 'user',
        evidence: [],
        confidence: 0.5,
        needsClarification: true,
        clarificationQuestion: `Has "${contractData.objective}" been completed?`,
        clarificationOptions: [
          { label: 'Yes, it\'s done', value: 'yes' },
          { label: 'Not yet', value: 'no' },
          { label: 'Partially done', value: 'partial' },
        ],
      }
    
    case 'third_party':
      // Third-party verifiable: Check external sources
      return verifyThirdPartyVerifiable(contractData, events || [])
    
    default:
      return {
        verified: false,
        method: 'system',
        evidence: [],
        confidence: 0,
        needsClarification: false,
      }
  }
}

/**
 * Verify self-verifiable outcomes (content/artifacts produced)
 */
function verifySelfVerifiable(
  contract: any,
  events: any[]
): VerificationResult {
  // Check if content/artifacts were produced
  const contentEvents = events.filter(e => 
    e.event_type === 'action_taken' &&
    (e.event_data?.type === 'content' || e.event_data?.type === 'artifact')
  )
  
  if (contentEvents.length > 0) {
    return {
      verified: true,
      method: 'self',
      evidence: contentEvents.map(e => e.event_data?.description || 'Content produced'),
      confidence: 0.9,
      needsClarification: false,
    }
  }
  
  return {
    verified: false,
    method: 'self',
    evidence: [],
    confidence: 0.3,
    needsClarification: false,
  }
}

/**
 * Verify system-verifiable outcomes (execution events with proofs)
 */
function verifySystemVerifiable(
  contract: any,
  events: any[],
  kpis: any[]
): VerificationResult {
  const evidence: string[] = []
  let verified = false
  
  // Check KPIs
  for (const kpi of kpis) {
    if (kpi.target_value && kpi.current_value >= kpi.target_value) {
      evidence.push(`${kpi.kpi_key}: ${kpi.current_value}/${kpi.target_value}`)
      verified = true
    }
  }
  
  // Check execution events with proofs
  const proofEvents = events.filter(e => e.proof_id || e.proof_url)
  if (proofEvents.length > 0) {
    evidence.push(`${proofEvents.length} actions completed with proof`)
    verified = true
  }
  
  // Check if all required actions completed
  const criteria = contract.verification_plan?.criteria || []
  const criteriaMet = criteria.filter((criterion: string) => {
    // Check if criterion is met by events
    return events.some(e => 
      e.event_data?.description?.toLowerCase().includes(criterion.toLowerCase()) ||
      e.event_data?.action?.toLowerCase().includes(criterion.toLowerCase())
    )
  })
  
  if (criteriaMet.length === criteria.length && criteria.length > 0) {
    verified = true
    evidence.push(`All ${criteria.length} criteria met`)
  }
  
  return {
    verified,
    method: 'system',
    evidence,
    confidence: verified ? 0.9 : 0.4,
    needsClarification: !verified && evidence.length === 0,
    clarificationQuestion: verified ? undefined : `What's blocking "${contract.objective}"?`,
    clarificationOptions: verified ? undefined : [
      { label: 'Need more time', value: 'time' },
      { label: 'Missing information', value: 'info' },
      { label: 'Technical issue', value: 'technical' },
    ],
  }
}

/**
 * Verify third-party verifiable outcomes (external confirmation)
 */
async function verifyThirdPartyVerifiable(
  contract: any,
  events: any[]
): Promise<VerificationResult> {
  // Check for third-party proof (webhooks, API responses, etc.)
  const thirdPartyProofs = events.filter(e => 
    e.proof_type === 'api_response' || 
    e.proof_type === 'third_party' ||
    e.proof_url
  )
  
  if (thirdPartyProofs.length > 0) {
    return {
      verified: true,
      method: 'third_party',
      evidence: thirdPartyProofs.map(e => e.proof_url || 'Third-party confirmation received'),
      confidence: 0.85,
      needsClarification: false,
    }
  }
  
  return {
    verified: false,
    method: 'third_party',
    evidence: [],
    confidence: 0.3,
    needsClarification: true,
    clarificationQuestion: 'Waiting for external confirmation. Has the objective been achieved?',
    clarificationOptions: [
      { label: 'Yes', value: 'yes' },
      { label: 'Not yet', value: 'no' },
    ],
  }
}

/**
 * Run verification loop: Check outcome, escalate if needed, continue until done
 */
export async function runVerificationLoop(
  contractId: string,
  responsibilityId: string,
  userId: string,
  maxIterations: number = 5
): Promise<{
  verified: boolean
  iterations: number
  finalResult: VerificationResult
}> {
  let iterations = 0
  let lastResult: VerificationResult | null = null
  
  while (iterations < maxIterations) {
    iterations++
    
    const result = await verifyContractOutcome(contractId, responsibilityId, userId)
    lastResult = result
    
    // Record verification check
    await recordResponsibilityEvent({
      responsibilityId,
      contractId,
      userId,
      eventType: 'verification_check',
      eventData: {
        iteration: iterations,
        verified: result.verified,
        confidence: result.confidence,
        evidence: result.evidence,
      },
    })
    
    if (result.verified) {
      // Mark contract as verified
      await verifyContract(contractId, 'system')
      return {
        verified: true,
        iterations,
        finalResult: result,
      }
    }
    
    // If needs clarification, wait for user response
    if (result.needsClarification) {
      // Return early - user needs to respond
      return {
        verified: false,
        iterations,
        finalResult: result,
      }
    }
    
    // If not verified and no clarification needed, try alternative strategy
    // This would trigger strategy adjustment (implemented separately)
    if (result.nextAction) {
      // Record that we're trying alternative approach
      await recordResponsibilityEvent({
        responsibilityId,
        contractId,
        userId,
        eventType: 'state_changed',
        eventData: {
          action: 'strategy_adjustment',
          reason: result.nextAction,
        },
      })
    }
    
    // Wait before next check (exponential backoff)
    await new Promise(resolve => setTimeout(resolve, Math.min(1000 * Math.pow(2, iterations), 10000)))
  }
  
  // Max iterations reached
  return {
    verified: false,
    iterations,
    finalResult: lastResult || {
      verified: false,
      method: 'system',
      evidence: [],
      confidence: 0,
      needsClarification: true,
      clarificationQuestion: 'Verification loop reached maximum iterations. Is the objective complete?',
    },
  }
}
