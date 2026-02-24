/**
 * GUARANTEE SYSTEM - Guarantee Compiler
 * 
 * PHASE 2: Translate user intent and behavior into guarantees
 */

import { createClient } from '@/lib/supabase/server'
import { getUserPatterns } from '@/lib/initiative/pattern-learning'
import type { GuaranteeType } from './guarantee-model'
import { createGuarantee } from './guarantee-model'

export type GuaranteeSource = 'repeated_actions' | 'learned_pattern' | 'risk_signal' | 'guard_created'

export interface GuaranteeSuggestion {
  type: GuaranteeType
  description: string
  scope: string
  reason: string
  confidence: number
  source: GuaranteeSource
}

/**
 * Compile guarantees from user behavior
 */
export async function compileGuaranteesFromBehavior(userId: string): Promise<GuaranteeSuggestion[]> {
  const suggestions: GuaranteeSuggestion[] = []
  const supabase = await createClient()

  // Source 1: Repeated initiative actions
  // Get all executed candidates and group in memory
  const { data: allExecuted } = await supabase
    .from('obligation_candidates')
    .select('type, domain')
    .eq('user_id', userId)
    .eq('actionability_status', 'executed')

  // Group by type and domain
  const actionCounts = new Map<string, number>()
  for (const action of allExecuted || []) {
    const key = `${action.type}-${action.domain || 'all'}`
    actionCounts.set(key, (actionCounts.get(key) || 0) + 1)
  }

  // Filter to those with 3+ occurrences
  const repeatedActions = Array.from(actionCounts.entries())
    .filter(([_, count]) => count >= 3)
    .map(([key, count]) => {
      const [type, domain] = key.split('-')
      return { type, domain: domain === 'all' ? undefined : domain, count }
    })

  for (const action of repeatedActions || []) {
    const suggestion = inferGuaranteeFromRepeatedAction(action.type, action.domain)
    if (suggestion) {
      suggestions.push({
        ...suggestion,
        source: 'repeated_actions',
        confidence: 0.7,
      })
    }
  }

  // Source 2: Learned patterns
  const patterns = await getUserPatterns(userId)
  for (const pattern of patterns) {
    if (pattern.confidence >= 0.7 && pattern.occurrenceCount >= 3) {
      const suggestion = inferGuaranteeFromPattern(pattern.patternType)
      if (suggestion) {
        suggestions.push({
          ...suggestion,
          source: 'learned_pattern',
          confidence: pattern.confidence,
        })
      }
    }
  }

  // Source 3: Created guards (responsibilities)
  const { data: guards } = await supabase
    .from('responsibilities')
    .select('outcome, domain')
    .eq('user_id', userId)
    .eq('state', 'stable')
    .limit(20)

  const guardTypes = new Map<string, number>()
  for (const guard of guards || []) {
    const key = `${guard.outcome}-${guard.domain || 'all'}`
    guardTypes.set(key, (guardTypes.get(key) || 0) + 1)
  }

  for (const [key, count] of guardTypes.entries()) {
    if (count >= 2) {
      const [outcome, domain] = key.split('-')
      const suggestion = inferGuaranteeFromGuard(outcome, domain)
      if (suggestion) {
        suggestions.push({
          ...suggestion,
          source: 'guard_created',
          confidence: 0.8,
        })
      }
    }
  }

  // Source 4: Risk signals
  const { data: riskSignals } = await supabase
    .from('risk_signals')
    .select('signal_type, domain')
    .eq('user_id', userId)
    .eq('severity', 'high')
    .limit(10)

  for (const signal of riskSignals || []) {
    const suggestion = inferGuaranteeFromRiskSignal(signal.signal_type, signal.domain)
    if (suggestion) {
      suggestions.push({
        ...suggestion,
        source: 'risk_signal',
        confidence: 0.6,
      })
    }
  }

  return suggestions
}

/**
 * Store guarantee suggestions
 */
export async function storeGuaranteeSuggestions(
  userId: string,
  suggestions: GuaranteeSuggestion[]
): Promise<void> {
  const supabase = await createClient()

  // Check for existing suggestions
  const { data: existing } = await supabase
    .from('guarantee_suggestions')
    .select('type, scope')
    .eq('user_id', userId)
    .eq('status', 'pending')

  const existingKeys = new Set((existing || []).map(s => `${s.type}-${s.scope}`))

  const toInsert = suggestions
    .filter(s => !existingKeys.has(`${s.type}-${s.scope}`))
    .map(s => ({
      user_id: userId,
      type: s.type,
      description: s.description,
      scope: s.scope,
      reason: s.reason,
      confidence: s.confidence,
      source: s.source,
    }))

  if (toInsert.length > 0) {
    await supabase
      .from('guarantee_suggestions')
      .insert(toInsert)
  }
}

/**
 * Accept a guarantee suggestion (creates the guarantee)
 */
export async function acceptGuaranteeSuggestion(
  userId: string,
  suggestionId: string
): Promise<void> {
  const supabase = await createClient()

  // Get suggestion
  const { data: suggestion } = await supabase
    .from('guarantee_suggestions')
    .select('*')
    .eq('id', suggestionId)
    .eq('user_id', userId)
    .single()

  if (!suggestion) {
    throw new Error('Suggestion not found')
  }

  // Create guarantee
  await createGuarantee(userId, {
    type: suggestion.type as GuaranteeType,
    description: suggestion.description,
    scope: suggestion.scope,
    confidence: suggestion.confidence,
  })

  // Mark suggestion as accepted
  await supabase
    .from('guarantee_suggestions')
    .update({
      status: 'accepted',
      accepted_at: new Date().toISOString(),
    })
    .eq('id', suggestionId)
}

// Helper functions to infer guarantees

function inferGuaranteeFromRepeatedAction(
  actionType: string,
  domain?: string
): GuaranteeSuggestion | null {
  const map: Record<string, Partial<GuaranteeSuggestion>> = {
    trial_ending: {
      type: 'trial_management',
      description: 'Never pay for unused subscriptions',
      scope: domain ? `trials for ${domain}` : 'all trials',
      reason: 'You consistently cancel trials before they convert',
    },
    refund_pending: {
      type: 'refund_follow_up',
      description: 'Refunds always followed up',
      scope: domain ? `refunds from ${domain}` : 'all refunds',
      reason: 'You consistently follow up on refund requests',
    },
    invoice_available: {
      type: 'invoice_collection',
      description: 'All invoices collected monthly',
      scope: domain ? `invoices from ${domain}` : 'all invoices',
      reason: 'You consistently download invoices',
    },
    price_increase: {
      type: 'price_monitoring',
      description: 'Price increases always reviewed',
      scope: domain ? `prices for ${domain}` : 'all subscriptions',
      reason: 'You consistently review price changes',
    },
  }

  const match = map[actionType]
  if (!match) return null

  return {
    type: match.type!,
    description: match.description!,
    scope: match.scope!,
    reason: match.reason!,
    confidence: 0.7,
    source: 'repeated_actions',
  }
}

function inferGuaranteeFromPattern(patternType: string): GuaranteeSuggestion | null {
  const map: Record<string, Partial<GuaranteeSuggestion>> = {
    always_cancels_trials: {
      type: 'trial_management',
      description: 'Never pay for unused subscriptions',
      scope: 'all trials',
      reason: 'You always cancel trials before they convert',
    },
    always_downloads_invoices: {
      type: 'invoice_collection',
      description: 'All invoices collected monthly',
      scope: 'all invoices',
      reason: 'You always download invoices when available',
    },
    always_disputes_charges: {
      type: 'billing_correction',
      description: 'Billing errors always corrected',
      scope: 'all charges',
      reason: 'You always dispute incorrect charges',
    },
    always_reviews_price_changes: {
      type: 'price_monitoring',
      description: 'Price increases always reviewed',
      scope: 'all subscriptions',
      reason: 'You always review price changes',
    },
  }

  const match = map[patternType]
  if (!match) return null

  return {
    type: match.type!,
    description: match.description!,
    scope: match.scope!,
    reason: match.reason!,
    confidence: 0.8,
    source: 'learned_pattern',
  }
}

function inferGuaranteeFromGuard(outcome: string, domain?: string): GuaranteeSuggestion | null {
  // Map common guard outcomes to guarantees
  if (outcome.includes('cancel') || outcome.includes('trial')) {
    return {
      type: 'trial_management',
      description: 'Never pay for unused subscriptions',
      scope: domain || 'all subscriptions',
      reason: `You have multiple guards watching ${domain || 'subscriptions'}`,
      confidence: 0.8,
      source: 'guard_created',
    }
  }

  if (outcome.includes('invoice') || outcome.includes('receipt')) {
    return {
      type: 'invoice_collection',
      description: 'All invoices collected monthly',
      scope: domain || 'all invoices',
      reason: `You have multiple guards collecting ${domain || 'invoices'}`,
      confidence: 0.8,
      source: 'guard_created',
    }
  }

  return null
}

function inferGuaranteeFromRiskSignal(signalType: string, domain?: string): GuaranteeSuggestion | null {
  if (signalType.includes('subscription') || signalType.includes('trial')) {
    return {
      type: 'subscription_protection',
      description: 'Subscription protection',
      scope: domain || 'all subscriptions',
      reason: `High-risk signals detected for ${domain || 'subscriptions'}`,
      confidence: 0.6,
      source: 'risk_signal',
    }
  }

  return null
}
