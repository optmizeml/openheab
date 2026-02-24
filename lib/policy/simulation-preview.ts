/**
 * POLICY BRAIN - Simulation Preview
 * 
 * PHASE 5: Shows how system would have handled past cases
 */

import { createClient } from '@/lib/supabase/server'
import { makeDecision } from './decision-engine'
import type { PolicyCategory } from './user-policy'

export interface SimulationCase {
  id: string
  actionDescription: string
  category: PolicyCategory
  domain: string
  riskLevel: 'low' | 'medium' | 'high' | 'critical'
  confidence: 'certain' | 'very_likely' | 'needs_review'
  reversible: boolean
  actualDecision: 'approved' | 'denied' | 'auto'
  simulatedDecision: 'auto_execute' | 'ask_user' | 'do_not_execute'
  simulatedReason: string
}

/**
 * PHASE 5: Simulate how current policy would handle last N cases
 */
export async function simulatePastCases(
  userId: string,
  limit: number = 5
): Promise<SimulationCase[]> {
  const supabase = await createClient()

  // Get recent action records
  const { data: actions, error } = await supabase
    .from('action_records')
    .select('*')
    .eq('user_id', userId)
    .order('performed_at', { ascending: false })
    .limit(limit)

  if (error || !actions || actions.length === 0) {
    return []
  }

  // Get approval history (would need approval tracking table)
  // For now, infer from action records

  const simulations: SimulationCase[] = []

  for (const action of actions) {
    // Infer category from action type
    const category = inferCategoryFromActionType(action.action_type)
    if (!category) continue

    // Infer risk level and confidence from action
    const riskLevel = inferRiskLevel(action.action_type, action.confidence_level)
    const confidence = action.confidence_level as 'certain' | 'very_likely' | 'needs_review'
    const reversible = action.reversible

    // Simulate decision with current policy
    const decision = await makeDecision({
      userId,
      category,
      domain: action.domain,
      actionType: action.action_type,
      riskLevel,
      confidence,
      reversible,
      isNewDomain: false, // These are past cases, so domain is known
    })

    // Infer actual decision (would need approval tracking)
    // For now, assume if action was performed, it was approved or auto
    const actualDecision: 'approved' | 'denied' | 'auto' = 'approved'

    simulations.push({
      id: action.id,
      actionDescription: action.action_description,
      category,
      domain: action.domain,
      riskLevel,
      confidence,
      reversible,
      actualDecision,
      simulatedDecision: decision.decision,
      simulatedReason: decision.reason,
    })
  }

  return simulations
}

/**
 * Infer category from action type
 */
function inferCategoryFromActionType(actionType: string): PolicyCategory | null {
  const typeLower = actionType.toLowerCase()

  if (typeLower.includes('subscription') || typeLower.includes('cancel')) {
    return 'subscriptions'
  }
  if (typeLower.includes('refund')) {
    return 'refunds'
  }
  if (typeLower.includes('invoice') || typeLower.includes('receipt') || typeLower.includes('download')) {
    return 'invoices'
  }
  if (typeLower.includes('payment') || typeLower.includes('charge')) {
    return 'payments'
  }
  if (typeLower.includes('account')) {
    return 'accounts'
  }
  if (typeLower.includes('email') || typeLower.includes('send') || typeLower.includes('message')) {
    return 'communication'
  }

  return null
}

/**
 * Infer risk level from action type and confidence
 */
function inferRiskLevel(
  actionType: string,
  confidenceLevel: string
): 'low' | 'medium' | 'high' | 'critical' {
  const typeLower = actionType.toLowerCase()

  if (typeLower.includes('delete') && typeLower.includes('account')) {
    return 'critical'
  }
  if (typeLower.includes('cancel') && typeLower.includes('subscription')) {
    return 'medium'
  }
  if (typeLower.includes('payment') || typeLower.includes('charge')) {
    return 'high'
  }
  if (typeLower.includes('download') || typeLower.includes('invoice')) {
    return 'low'
  }

  // Default based on confidence
  if (confidenceLevel === 'needs_review') {
    return 'medium'
  }

  return 'medium'
}
