/**
 * Outcome Ownership Layer
 * Verifies outcomes and detects failures
 * 
 * This layer ensures the system:
 * - Actually achieves the stated outcome
 * - Detects when outcomes are not achieved
 * - Triggers corrections automatically
 */

import { createClient } from '@/lib/supabase/server'
import { emitEvent } from './engine'
import { transitionResponsibilityState } from './responsibility-model'

export interface OutcomeVerification {
  achieved: boolean
  actualOutcome?: string
  failureReason?: string
  correctionsNeeded?: string[]
}

/**
 * Verify if responsibility outcome has been achieved
 */
export async function verifyOutcome(responsibilityId: string): Promise<OutcomeVerification> {
  const supabase = await createClient()

  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('outcome, stop_conditions_json, goal_id')
    .eq('id', responsibilityId)
    .single()

  if (!responsibility) {
    return { achieved: false, failureReason: 'Responsibility not found' }
  }

  const expectedOutcome = responsibility.outcome
  const stopConditions = responsibility.stop_conditions_json as any

  // Get goal metrics to check success conditions
  if (responsibility.goal_id) {
    const { data: metrics } = await supabase
      .from('outcome_metrics')
      .select('key, value')
      .eq('goal_id', responsibility.goal_id)

    // Check success conditions
    if (stopConditions?.success) {
      for (const successCondition of stopConditions.success) {
        // Parse condition (e.g., "pipeline_reaches_10_clients")
        if (successCondition.includes('pipeline_reaches')) {
          const target = parseInt(successCondition.match(/\d+/)?.[0] || '0')
          const currentClients = metrics?.find(m => m.key === 'qualified_leads')?.value || 0
          
          if (currentClients >= target) {
            // Outcome achieved!
            await recordOutcomeAchievement(responsibilityId, expectedOutcome, `Pipeline reached ${currentClients} clients`)
            await transitionResponsibilityState(responsibilityId, 'complete', 'success_condition_met', {
              condition: successCondition,
              value: currentClients,
            })
            
            return {
              achieved: true,
              actualOutcome: `Pipeline reached ${currentClients} clients`,
            }
          }
        }
        
        // Add more condition parsers as needed
      }
    }

    // Check failure conditions
    if (stopConditions?.failure) {
      for (const failureCondition of stopConditions.failure) {
        if (failureCondition.includes('conversion_rate_below')) {
          const threshold = parseFloat(failureCondition.match(/[\d.]+/)?.[0] || '0')
          const emailsSent = metrics?.find(m => m.key === 'emails_sent')?.value || 0
          const repliesReceived = metrics?.find(m => m.key === 'replies_received')?.value || 0
          const conversionRate = emailsSent > 0 ? repliesReceived / emailsSent : 0
          
          if (conversionRate < threshold && emailsSent >= 10) {
            // Failure condition met
            await recordOutcomeFailure(responsibilityId, expectedOutcome, 
              `Conversion rate ${(conversionRate * 100).toFixed(1)}% below threshold ${(threshold * 100).toFixed(1)}%`)
            await transitionResponsibilityState(responsibilityId, 'under_converting', 'failure_condition_met', {
              condition: failureCondition,
              conversionRate,
            })
            
            return {
              achieved: false,
              failureReason: `Conversion rate too low: ${(conversionRate * 100).toFixed(1)}%`,
              correctionsNeeded: ['improve_messaging', 'adjust_icp', 'switch_channel'],
            }
          }
        }
      }
    }
  }

  // Default: outcome not yet achieved, but no failure
  return {
    achieved: false,
    actualOutcome: 'In progress',
  }
}

/**
 * Record outcome achievement
 */
async function recordOutcomeAchievement(
  responsibilityId: string,
  expectedOutcome: string,
  actualOutcome: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('outcome_ownership')
    .insert({
      responsibility_id: responsibilityId,
      expected_outcome: expectedOutcome,
      actual_outcome: actualOutcome,
      achieved: true,
      verified_at: new Date().toISOString(),
    })

  // Emit event
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('goal_id')
    .eq('id', responsibilityId)
    .single()

  if (responsibility?.goal_id) {
    const { data: run } = await supabase
      .from('execution_runs')
      .select('id')
      .eq('goal_id', responsibility.goal_id)
      .order('started_at', { ascending: false })
      .limit(1)
      .single()

    if (run) {
      await emitEvent(run.id, responsibility.goal_id, {
        kind: 'outcome_verified',
        message: `Outcome achieved: ${actualOutcome}`,
        data: {
          expectedOutcome,
          actualOutcome,
          achieved: true,
        },
      })
    }
  }
}

/**
 * Record outcome failure
 */
async function recordOutcomeFailure(
  responsibilityId: string,
  expectedOutcome: string,
  failureReason: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('outcome_ownership')
    .insert({
      responsibility_id: responsibilityId,
      expected_outcome: expectedOutcome,
      actual_outcome: null,
      achieved: false,
      failure_reason: failureReason,
    })

  // Emit event
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .select('goal_id')
    .eq('id', responsibilityId)
    .single()

  if (responsibility?.goal_id) {
    const { data: run } = await supabase
      .from('execution_runs')
      .select('id')
      .eq('goal_id', responsibility.goal_id)
      .order('started_at', { ascending: false })
      .limit(1)
      .single()

    if (run) {
      await emitEvent(run.id, responsibility.goal_id, {
        kind: 'outcome_verified',
        message: `Outcome not achieved: ${failureReason}`,
        data: {
          expectedOutcome,
          achieved: false,
          failureReason,
        },
      })
    }
  }
}
