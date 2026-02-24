/**
 * Content Operator
 * 
 * Operator wrapper around content-related packs.
 */

import { RouterOutput } from '../router'
import { generateContentPack, type ContentPackOutput } from '../packs/content-pack'
import { generateOutcomeContract } from '../outcome-contracts'
import { generateProofSummary } from '../proof-engine'
import { determineInference } from '../inference-policy'
import { resolveCapability } from '../capability-resolution'

export interface ContentOperatorResult {
  packOutput: ContentPackOutput
  outcomeContract: any
  proofSummary: any
  nextActions: string[]
  inferredFields: Record<string, any>
}

/**
 * Execute content operator
 */
export async function executeContentOperator(
  intentText: string,
  routerOutput: RouterOutput,
  userId?: string,
  availableMemory?: Record<string, any>
): Promise<ContentOperatorResult> {
  // Determine inference
  const requiredFields = ['platforms', 'niche', 'tone', 'format']
  const inference = determineInference(intentText, routerOutput, requiredFields, availableMemory)
  
  // Generate pack output
  const packOutput = await generateContentPack(intentText, {
    platforms: inference.inferred.platforms ? [inference.inferred.platforms] : undefined,
    niche: inference.inferred.niche,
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
