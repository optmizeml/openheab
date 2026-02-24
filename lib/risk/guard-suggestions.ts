/**
 * PHASE 3: Guard Suggestions
 * 
 * Convert RiskSignals → Suggested Guards
 * Single-click activation
 */

import { createClient } from '@/lib/supabase/server'
import { RiskSignal, RiskSignalType } from './passive-scan'

export interface GuardSuggestion {
  riskSignalId: string
  riskType: RiskSignalType
  suggestedGuard: {
    outcome: string
    domain: string
    description: string
  }
  confidence: number
}

/**
 * Convert risk signal to guard suggestion
 */
export function riskSignalToGuardSuggestion(signal: RiskSignal): GuardSuggestion {
  const suggestions: Record<RiskSignalType, { outcome: string; domain: string; description: string }> = {
    'recurring_charge': {
      outcome: 'Stop unwanted recurring charges',
      domain: 'business',
      description: 'Watch for recurring charges and cancel unwanted ones automatically',
    },
    'trial_ending': {
      outcome: 'Watch upcoming charges after trial periods',
      domain: 'business',
      description: 'Monitor accounts for charges when trial periods end',
    },
    'duplicate_charge': {
      outcome: 'Detect and prevent duplicate charges',
      domain: 'business',
      description: 'Identify duplicate charges and request refunds automatically',
    },
    'price_increase': {
      outcome: 'Watch for unexpected price increases',
      domain: 'business',
      description: 'Monitor subscriptions for price changes and notify you',
    },
    'unused_subscription': {
      outcome: 'Stop charges for unused subscriptions',
      domain: 'business',
      description: 'Identify and cancel subscriptions you\'re not using',
    },
  }
  
  const suggestion = suggestions[signal.type]
  
  return {
    riskSignalId: signal.id,
    riskType: signal.type,
    suggestedGuard: {
      outcome: suggestion.outcome,
      domain: suggestion.domain,
      description: suggestion.description,
    },
    confidence: signal.confidence,
  }
}

/**
 * Create guard from suggestion
 */
export async function createGuardFromSuggestion(
  userId: string,
  suggestion: GuardSuggestion
): Promise<{ guardId: string; goalId: string }> {
  const supabase = await createClient()
  
  // Create goal
  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .insert({
      user_id: userId,
      intent_text: suggestion.suggestedGuard.outcome,
      type: 'CUSTOM_EXECUTION',
      status: 'pending',
      domain: suggestion.suggestedGuard.domain,
    })
    .select()
    .single()
  
  if (goalError || !goal) {
    throw new Error('Failed to create goal')
  }
  
  // Create guard (responsibility)
  const { data: guard, error: guardError } = await supabase
    .from('responsibilities')
    .insert({
      user_id: userId,
      goal_id: goal.id,
      outcome: suggestion.suggestedGuard.outcome,
      domain: suggestion.suggestedGuard.domain,
      state: 'pre_validation',
      cadence: 'forever',
    })
    .select()
    .single()
  
  if (guardError || !guard) {
    throw new Error('Failed to create guard')
  }
  
  // Resolve the risk signal
  const { resolveRiskSignal } = await import('./passive-scan')
  await resolveRiskSignal(suggestion.riskSignalId, userId)
  
  return {
    guardId: guard.id,
    goalId: goal.id,
  }
}
