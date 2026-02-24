/**
 * Confidence Controller
 * 
 * Computes confidence scores and enforces confidence-weighted response control.
 * 
 * Rules:
 * - IF confidence < 0.75: MUST ask clarification OR stay in THINK mode
 * - IF confidence < 0.6: respond with partial answer + question, label LOW_CONFIDENCE
 */

import { RouterOutput } from './router'
import { OutcomeContract } from './outcome-contracts'

export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW' | 'VERY_LOW'

export interface ConfidenceScore {
  overall: number // 0-1
  mode: number
  domain: number
  actionability: number
  completeness: number
  level: ConfidenceLevel
  requiresClarification: boolean
  requiresRevision: boolean
}

/**
 * Compute confidence score from router output and context
 */
export function computeConfidenceScore(
  routerOutput: RouterOutput,
  outcomeContract?: OutcomeContract,
  responseLength?: number
): ConfidenceScore {
  // Extract individual confidence scores
  const modeConfidence = routerOutput.confidence.mode
  const domainConfidence = routerOutput.confidence.domain
  const actionabilityConfidence = routerOutput.confidence.actionability

  // Compute completeness confidence (heuristic)
  const completenessConfidence = computeCompletenessConfidence(
    routerOutput,
    outcomeContract,
    responseLength
  )

  // Overall confidence is minimum of all dimensions (conservative)
  const overall = Math.min(
    modeConfidence,
    domainConfidence,
    actionabilityConfidence,
    completenessConfidence
  )

  // Determine confidence level
  let level: ConfidenceLevel
  if (overall >= 0.85) {
    level = 'HIGH'
  } else if (overall >= 0.75) {
    level = 'MEDIUM'
  } else if (overall >= 0.6) {
    level = 'LOW'
  } else {
    level = 'VERY_LOW'
  }

  // Enforce rules
  const requiresClarification = overall < 0.75 || routerOutput.requiresClarification
  const requiresRevision = overall < 0.6

  return {
    overall,
    mode: modeConfidence,
    domain: domainConfidence,
    actionability: actionabilityConfidence,
    completeness: completenessConfidence,
    level,
    requiresClarification,
    requiresRevision,
  }
}

/**
 * Compute completeness confidence
 */
function computeCompletenessConfidence(
  routerOutput: RouterOutput,
  outcomeContract?: OutcomeContract,
  responseLength?: number
): number {
  let confidence = 1.0

  // Penalize if outcome contract missing (for EXECUTE/PREPARE)
  if ((routerOutput.mode === 'EXECUTE' || routerOutput.mode === 'PREPARE') && !outcomeContract) {
    confidence -= 0.2
  }

  // Penalize if response too short (heuristic)
  if (responseLength !== undefined && responseLength < 50) {
    confidence -= 0.3
  }

  // Reward if outcome contract has complete acceptance criteria
  if (outcomeContract && outcomeContract.acceptanceCriteria.length >= 3) {
    confidence += 0.1
  }

  return Math.max(0, Math.min(1, confidence))
}

/**
 * Apply confidence-weighted response control
 */
export function applyConfidenceControl(
  confidence: ConfidenceScore,
  routerOutput: RouterOutput,
  currentResponse: string
): {
  shouldClarify: boolean
  shouldRevise: boolean
  shouldBlockExecution: boolean
  revisedResponse?: string
  clarificationMessage?: string
} {
  const result = {
    shouldClarify: false,
    shouldRevise: false,
    shouldBlockExecution: false,
    revisedResponse: undefined as string | undefined,
    clarificationMessage: undefined as string | undefined,
  }

  // Rule: IF confidence < 0.75: MUST ask clarification OR stay in THINK mode
  if (confidence.overall < 0.75) {
    result.shouldClarify = true
    result.shouldBlockExecution = routerOutput.mode === 'EXECUTE'

    if (routerOutput.mode === 'EXECUTE') {
      result.clarificationMessage = "I want to make sure I understand correctly. Can you clarify what you'd like me to do?"
    } else {
      result.clarificationMessage = "I want to make sure I get this right. Can you provide a bit more detail?"
    }
  }

  // Rule: IF confidence < 0.6: respond with partial answer + question
  if (confidence.overall < 0.6) {
    result.shouldRevise = true
    result.shouldClarify = true

    // Generate partial answer + question
    const partialAnswer = currentResponse.substring(0, Math.min(200, currentResponse.length))
    result.revisedResponse = `${partialAnswer}\n\nI want to make sure I understand correctly. Can you clarify: ${getClarificationQuestion(confidence)}`
    result.clarificationMessage = getClarificationQuestion(confidence)
  }

  // Rule: MUST NOT finalize answer if confidence < 0.75
  if (confidence.overall < 0.75 && routerOutput.mode !== 'THINK') {
    result.shouldBlockExecution = true
  }

  return result
}

/**
 * Get clarification question based on low confidence dimension
 */
function getClarificationQuestion(confidence: ConfidenceScore): string {
  const lowestDimension = Math.min(
    confidence.mode,
    confidence.domain,
    confidence.actionability,
    confidence.completeness
  )

  if (lowestDimension === confidence.mode) {
    return "What would you like me to do? (Write content, create a plan, or actually execute?)"
  } else if (lowestDimension === confidence.domain) {
    return "What domain is this for? (Sales, admin, content, etc.)"
  } else if (lowestDimension === confidence.actionability) {
    return "Do you want me to just create this, or actually execute it?"
  } else {
    return "Can you provide more details about what you need?"
  }
}

/**
 * Store confidence score with conversation turn
 */
export async function storeConfidenceScore(
  runId: string,
  userId: string,
  confidence: ConfidenceScore,
  supabase: any
): Promise<void> {
  try {
    await supabase.from('conversation_turns').update({
      confidence_score: confidence.overall,
      confidence_level: confidence.level,
      confidence_breakdown: {
        mode: confidence.mode,
        domain: confidence.domain,
        actionability: confidence.actionability,
        completeness: confidence.completeness,
      },
    }).eq('id', runId)
  } catch (error) {
    console.warn('Failed to store confidence score:', error)
  }
}
