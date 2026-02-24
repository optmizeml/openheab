/**
 * PHASE 1: Mode Decision - Single Source of Truth
 * 
 * This is the canonical "Mode Decision" object returned by the router.
 * It enforces mode truth and prevents wrong-mode behavior.
 */

import type { Mode, Domain } from './types/canonical'

export interface ModeDecision {
  mode: Mode
  domain: Domain
  actionability: 'pure_content' | 'plan_only' | 'requires_external_action'
  confidence: {
    mode: number
    domain: number
    actionability: number
    overall: number
  }
  reasons: {
    mode: string
    domain: string
    actionability: string
  }
  requiresClarification: boolean
  clarificationQuestion?: string
  clarificationOptions?: Array<{
    label: string
    value: string
    explanation: string
  }>
}

/**
 * Create a ModeDecision from router output
 */
export function createModeDecision(
  mode: Mode,
  domain: Domain,
  actionability: 'pure_content' | 'plan_only' | 'requires_external_action',
  confidence: {
    mode: number
    domain: number
    actionability: number
  },
  reasons: {
    mode: string
    domain: string
    actionability: string
  },
  requiresClarification = false,
  clarificationQuestion?: string,
  clarificationOptions?: Array<{ label: string; value: string; explanation: string }>
): ModeDecision {
  return {
    mode,
    domain,
    actionability,
    confidence: {
      ...confidence,
      overall: (confidence.mode + confidence.domain + confidence.actionability) / 3,
    },
    reasons,
    requiresClarification,
    clarificationQuestion,
    clarificationOptions,
  }
}

/**
 * Validate mode decision is consistent
 */
export function validateModeDecision(decision: ModeDecision): {
  valid: boolean
  issues: string[]
} {
  const issues: string[] = []

  // THINK mode must have pure_content actionability
  if (decision.mode === 'THINK' && decision.actionability !== 'pure_content') {
    issues.push('THINK mode must have pure_content actionability')
  }

  // PREPARE mode must have plan_only actionability
  if (decision.mode === 'PREPARE' && decision.actionability !== 'plan_only') {
    issues.push('PREPARE mode must have plan_only actionability')
  }

  // EXECUTE mode must have requires_external_action actionability
  if (decision.mode === 'EXECUTE' && decision.actionability !== 'requires_external_action') {
    issues.push('EXECUTE mode must have requires_external_action actionability')
  }

  // Confidence must be between 0 and 1
  if (decision.confidence.mode < 0 || decision.confidence.mode > 1) {
    issues.push('Mode confidence must be between 0 and 1')
  }

  if (decision.confidence.domain < 0 || decision.confidence.domain > 1) {
    issues.push('Domain confidence must be between 0 and 1')
  }

  if (decision.confidence.actionability < 0 || decision.confidence.actionability > 1) {
    issues.push('Actionability confidence must be between 0 and 1')
  }

  return {
    valid: issues.length === 0,
    issues,
  }
}
