/**
 * Sales Operator
 * 
 * Operator wrapper around sales-related packs.
 * - Chooses the right pack
 * - Applies inference + memory
 * - Produces outcome contract + proof summary + next actions
 */

import { RouterOutput } from '../router'
import { generateSalesScriptPack, type SalesScriptPackOutput } from '../packs/sales-script-pack'
import { generateOutreachPack, type OutreachPackOutput } from '../packs/outreach-pack'
import { generateOutcomeContract } from '../outcome-contracts'
import { generateProofSummary } from '../proof-engine'
import { determineInference } from '../inference-policy'
import { resolveCapability } from '../capability-resolution'

export interface SalesOperatorResult {
  packOutput: SalesScriptPackOutput | OutreachPackOutput
  outcomeContract: any
  proofSummary: any
  nextActions: string[]
  inferredFields: Record<string, any>
}

/**
 * Execute sales operator
 */
export async function executeSalesOperator(
  intentText: string,
  routerOutput: RouterOutput,
  userId?: string,
  availableMemory?: Record<string, any>
): Promise<SalesOperatorResult> {
  // Determine which pack to use
  const lowerIntent = intentText.toLowerCase()
  const useOutreachPack = lowerIntent.includes('outreach') || 
                          lowerIntent.includes('sequence') || 
                          lowerIntent.includes('campaign')
  
  // Determine inference
  const requiredFields = useOutreachPack 
    ? ['channels', 'target_audience', 'tone']
    : ['offer', 'target_audience', 'tone', 'objections']
  
  const inference = determineInference(intentText, routerOutput, requiredFields, availableMemory)
  
  // Generate pack output
  let packOutput: SalesScriptPackOutput | OutreachPackOutput
  if (useOutreachPack) {
    packOutput = await generateOutreachPack(intentText, {
      channels: inference.inferred.channels ? [inference.inferred.channels] : undefined,
      targetAudience: inference.inferred.target_audience,
    })
  } else {
    packOutput = await generateSalesScriptPack(intentText, {
      offer: inference.inferred.offer,
      targetAudience: inference.inferred.target_audience,
      objections: inference.inferred.objections ? [inference.inferred.objections] : undefined,
    })
  }
  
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
