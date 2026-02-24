/**
 * Negative Intelligence Layer
 * Prevents stupid actions, waste, and harm
 * 
 * This is the "forbid" layer that stops the system from:
 * - Scaling broken processes
 * - Wasting resources
 * - Causing harm
 * - Making irreversible mistakes
 */

import { createClient } from '@/lib/supabase/server'
import { emitEvent } from './engine'

export type NegativeIntelligenceAction = 'forbidden' | 'waste' | 'harm'

export interface NegativeIntelligenceCheck {
  allowed: boolean
  actionType?: NegativeIntelligenceAction
  reason: string
  data?: Record<string, any>
}

/**
 * Check if an action should be forbidden
 * This is called BEFORE any execution step
 */
export async function checkNegativeIntelligence(
  responsibilityId: string,
  action: {
    type: string
    description: string
    parameters: Record<string, any>
  }
): Promise<NegativeIntelligenceCheck> {
  const supabase = await createClient()

  // Get responsibility state and strategy
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('state, stop_conditions_json, strategy_json, constraints_json, goal_id')
    .eq('id', responsibilityId)
    .single()

  if (!responsibility) {
    return {
      allowed: true, // If no responsibility, allow (backward compatibility)
      reason: 'No responsibility found',
    }
  }

  const state = responsibility.state
  const stopConditions = responsibility.stop_conditions_json as any
  const strategy = responsibility.strategy_json as any
  const constraints = responsibility.constraints_json as any

  // FORBIDDEN: Scaling broken processes
  if (state === 'under_converting' || state === 'blocked') {
    if (action.type === 'scale' || action.type === 'increase_volume') {
      await recordNegativeIntelligence(responsibilityId, 'forbidden', action.description, 
        'Cannot scale when process is under-converting or blocked')
      
      return {
        allowed: false,
        actionType: 'forbidden',
        reason: 'Cannot scale broken process. Fix the issue first.',
        data: { currentState: state },
      }
    }
  }

  // FORBIDDEN: Actions that violate stop conditions
  if (stopConditions?.harm) {
    for (const harmCondition of stopConditions.harm) {
      if (action.description.toLowerCase().includes(harmCondition.toLowerCase())) {
        await recordNegativeIntelligence(responsibilityId, 'harm', action.description,
          `Action violates harm condition: ${harmCondition}`)
        
        return {
          allowed: false,
          actionType: 'harm',
          reason: `Action forbidden: ${harmCondition}`,
          data: { harmCondition },
        }
      }
    }
  }

  // WASTE: High-cost actions when budget is low
  if (action.parameters?.cost && constraints?.budget) {
    const cost = action.parameters.cost
    const budget = constraints.budget
    
    if (cost > budget * 0.5) {
      await recordNegativeIntelligence(responsibilityId, 'waste', action.description,
        `Action cost (${cost}) exceeds 50% of budget (${budget})`)
      
      return {
        allowed: false,
        actionType: 'waste',
        reason: 'Action cost too high relative to budget',
        data: { cost, budget },
      }
    }
  }

  // WASTE: Repeating failed actions
  if (responsibility.goal_id) {
    const { data: recentFailures } = await supabase
      .from('execution_events')
      .select('kind, message')
      .eq('goal_id', responsibility.goal_id)
      .eq('kind', 'error')
      .ilike('message', `%${action.type}%`)
      .order('ts', { ascending: false })
      .limit(5)

    if (recentFailures && recentFailures.length >= 3) {
      await recordNegativeIntelligence(responsibilityId, 'waste', action.description,
        `Action has failed ${recentFailures.length} times recently`)
      
      return {
        allowed: false,
        actionType: 'waste',
        reason: 'Action has failed multiple times. Try a different approach.',
        data: { failureCount: recentFailures.length },
      }
    }
  }

  // Allowed
  return {
    allowed: true,
    reason: 'Action approved by negative intelligence',
  }
}

/**
 * Record negative intelligence event
 */
async function recordNegativeIntelligence(
  responsibilityId: string,
  actionType: NegativeIntelligenceAction,
  actionDescription: string,
  reason: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('negative_intelligence')
    .insert({
      responsibility_id: responsibilityId,
      action_type: actionType,
      action_description: actionDescription,
      reason,
    })

  // Emit event
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('goal_id')
    .eq('id', responsibilityId)
    .single()

  if (responsibility?.goal_id) {
    // Get latest run
    const { data: run } = await supabase
      .from('execution_runs')
      .select('id')
      .eq('goal_id', responsibility.goal_id)
      .order('started_at', { ascending: false })
      .limit(1)
      .single()

    if (run) {
      await emitEvent(run.id, responsibility.goal_id, {
        kind: 'negative_intelligence_triggered',
        message: `Action prevented: ${reason}`,
        data: {
          actionType,
          actionDescription,
          reason,
        },
      })
    }
  }
}
