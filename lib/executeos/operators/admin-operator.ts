/**
 * Admin Operator
 * 
 * Operator wrapper around admin-related packs.
 */

import { RouterOutput } from '../router'
import { generateAdminPack, type AdminPackOutput } from '../packs/admin-pack'
import { generateOutcomeContract } from '../outcome-contracts'
import { generateProofSummary } from '../proof-engine'
import { determineInference } from '../inference-policy'
import { resolveCapability } from '../capability-resolution'

export interface AdminOperatorResult {
  packOutput: AdminPackOutput
  outcomeContract: any
  proofSummary: any
  nextActions: string[]
  inferredFields: Record<string, any>
}

/**
 * Execute admin operator
 */
export async function executeAdminOperator(
  intentText: string,
  routerOutput: RouterOutput,
  userId?: string,
  availableMemory?: Record<string, any>
): Promise<AdminOperatorResult> {
  // Determine inference
  const requiredFields = ['meeting_type', 'participants', 'urgency']
  const inference = determineInference(intentText, routerOutput, requiredFields, availableMemory)
  
  // Generate pack output
  const packOutput = await generateAdminPack(intentText, {
    meetingType: inference.inferred.meeting_type,
    participants: inference.inferred.participants ? [inference.inferred.participants] : undefined,
  })
  
  // Generate outcome contract
  const capabilityResolution = await resolveCapability(intentText, userId || 'anonymous')
  const outcomeContract = await generateOutcomeContract(
    intentText,
    routerOutput,
    capabilityResolution,
    userId
  )
  
  // Generate proof summary
  const proofSummary = generateProofSummary(
    intentText,
    capabilityResolution,
    outcomeContract
  )
  
  // Extract next actions
  const nextActions = proofSummary.next
  
  return {
    packOutput,
    outcomeContract,
    proofSummary,
    nextActions,
    inferredFields: inference.inferred,
  }
}
