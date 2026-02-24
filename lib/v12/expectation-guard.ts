/**
 * V12 — Expectation Guard
 * Classifies every command into supported_pattern / semi_supported / unsupported
 * Prevents mass UX failures with calm, non-technical messaging
 */

import type { CompiledIntent } from '@/lib/intents/compiler'
import type { CommandProposal } from '@/lib/agent/proposal-types'

export type CommandClassification = 'supported_pattern' | 'semi_supported' | 'unsupported'

export interface ExpectationGuardResult {
  classification: CommandClassification
  message?: string
  requiresClarification: boolean
}

// Known supported patterns (high reliability templates)
const SUPPORTED_PATTERNS = [
  // Billing patterns
  { keywords: ['billing', 'stripe', 'invoice', 'payment', 'subscription', 'charge'], action: 'billing_alignment' },
  { keywords: ['reconcile', 'align', 'sync', 'match'], action: 'billing_alignment' },
  
  // Inbox patterns
  { keywords: ['inbox', 'email', 'gmail', 'clean', 'archive', 'organize'], action: 'inbox_cleanup' },
  { keywords: ['unread', 'messages', 'emails'], action: 'inbox_cleanup' },
  
  // Support queue patterns
  { keywords: ['ticket', 'support', 'zendesk', 'close', 'resolve'], action: 'support_cleanup' },
  { keywords: ['open tickets', 'pending tickets'], action: 'support_cleanup' },
  
  // Dev workspace patterns
  { keywords: ['test', 'tests', 'failing', 'fix tests', 'run tests'], action: 'dev_test_repair' },
  { keywords: ['build', 'lint', 'type check'], action: 'dev_test_repair' },
  
  // Access reconciliation patterns
  { keywords: ['access', 'permissions', 'users', 'team', 'members'], action: 'access_reconciliation' },
  { keywords: ['who has access', 'review access'], action: 'access_reconciliation' },
] as const

/**
 * Classify command into expectation category
 */
export function classifyCommandExpectation(
  text: string,
  compiledIntent: CompiledIntent,
  proposal: CommandProposal
): ExpectationGuardResult {
  const normalizedText = text.toLowerCase().trim()

  // Check if matches supported pattern
  for (const pattern of SUPPORTED_PATTERNS) {
    const matchesKeywords = pattern.keywords.some((keyword) => normalizedText.includes(keyword))
    if (matchesKeywords && proposal.systems.length > 0) {
      return {
        classification: 'supported_pattern',
        requiresClarification: false,
      }
    }
  }

  // Check if subject detected but action ambiguous (semi_supported)
  const hasSubject = compiledIntent.subject_candidates.length > 0 || proposal.subject !== null
  const hasSystem = proposal.systems.length > 0
  const hasAction = proposal.steps.length > 0 && proposal.goal.length > 10

  if (hasSubject && (hasSystem || hasAction)) {
    return {
      classification: 'semi_supported',
      requiresClarification: proposal.notes.length > 0 || compiledIntent.requires_input,
    }
  }

  // Unsupported: no subject, no known action family
  return {
    classification: 'unsupported',
    message: 'To do this safely, I need to know which system to work in.',
    requiresClarification: true,
  }
}

/**
 * Get calm clarification message for unsupported commands
 */
export function getCalmClarificationMessage(classification: CommandClassification): string {
  if (classification === 'unsupported') {
    return 'To do this safely, I need to know which system to work in.'
  }

  if (classification === 'semi_supported') {
    return 'I can help with this. Which system should I use?'
  }

  return ''
}

/**
 * Check if command is safe to execute (supported or semi_supported with subject)
 */
export function isSafeToExecute(result: ExpectationGuardResult): boolean {
  return result.classification === 'supported_pattern' || 
         (result.classification === 'semi_supported' && !result.requiresClarification)
}
