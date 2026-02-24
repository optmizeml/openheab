/**
 * V12 — Safe Flow Biasing
 * Biases command routing toward high-reliability patterns
 * Mass adoption requires high reliability > high flexibility
 */

import type { CompiledIntent } from '@/lib/intents/compiler'
import type { CommandProposal } from '@/lib/agent/proposal-types'
import { classifyCommandExpectation, type CommandClassification } from './expectation-guard'

export interface SafeFlowBiasResult {
  priority: 'high' | 'medium' | 'low'
  shouldPrefer: boolean
  recommendedSystem?: string
}

// High-priority safe flows (known templates)
const SAFE_FLOW_PATTERNS = [
  { pattern: 'billing_alignment', systems: ['stripe'], priority: 'high' as const },
  { pattern: 'inbox_cleanup', systems: ['gmail'], priority: 'high' as const },
  { pattern: 'support_cleanup', systems: ['zendesk'], priority: 'high' as const },
  { pattern: 'dev_test_repair', systems: ['github', 'local_runtime'], priority: 'high' as const },
  { pattern: 'access_reconciliation', systems: ['slack', 'github'], priority: 'high' as const },
] as const

/**
 * Apply safe flow biasing to command
 */
export function applySafeFlowBias(
  text: string,
  compiledIntent: CompiledIntent,
  proposal: CommandProposal
): SafeFlowBiasResult {
  const classification = classifyCommandExpectation(text, compiledIntent, proposal)

  // Supported patterns get high priority
  if (classification.classification === 'supported_pattern') {
    // Find matching safe flow pattern
    for (const safeFlow of SAFE_FLOW_PATTERNS) {
      const normalizedText = text.toLowerCase()
      if (
        (safeFlow.pattern === 'billing_alignment' && (normalizedText.includes('billing') || normalizedText.includes('stripe'))) ||
        (safeFlow.pattern === 'inbox_cleanup' && (normalizedText.includes('inbox') || normalizedText.includes('email'))) ||
        (safeFlow.pattern === 'support_cleanup' && (normalizedText.includes('ticket') || normalizedText.includes('support'))) ||
        (safeFlow.pattern === 'dev_test_repair' && (normalizedText.includes('test') || normalizedText.includes('build'))) ||
        (safeFlow.pattern === 'access_reconciliation' && (normalizedText.includes('access') || normalizedText.includes('permission')))
      ) {
        return {
          priority: safeFlow.priority,
          shouldPrefer: true,
          recommendedSystem: safeFlow.systems[0],
        }
      }
    }

    return {
      priority: 'high',
      shouldPrefer: true,
    }
  }

  // Semi-supported gets medium priority
  if (classification.classification === 'semi_supported') {
    return {
      priority: 'medium',
      shouldPrefer: false,
    }
  }

  // Unsupported gets low priority
  return {
    priority: 'low',
    shouldPrefer: false,
  }
}

/**
 * Check if command should be routed (strict mode check)
 */
export function shouldRouteInStrictMode(
  classification: CommandClassification,
  strictMode: boolean
): boolean {
  if (!strictMode) {
    return true // Normal mode: allow all
  }

  // Strict mode: only allow supported patterns
  return classification === 'supported_pattern'
}
