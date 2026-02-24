/**
 * Outcome Ownership Engine
 * 
 * PHASE 5 — OUTCOME OWNERSHIP ENGINE
 * 
 * Tasks do not end at "done". They end when outcomes are achieved.
 * 
 * Implements:
 * - outcome tracking (monitors progress toward outcome, not just completion)
 * - follow-up verification (checks if outcome actually occurred)
 * - strategy adjustment (adapts approach if outcome not achieved)
 */

import { createClient } from '@/lib/supabase/server'
import { OutcomeContract, CompletionMethod, isOutcomeContractSatisfied } from './outcome-contracts'
import { verifyOutcome, checkOutcomeMet, type OutcomeStatus } from './outcome-verification'
import { scheduleFollowThrough, checkFollowThrough, recordFollowThroughResponse } from './follow-through'
import { ExecutionPlan } from './planner'
import { getOpenAIClient } from '@/lib/openai'
import { selectModel } from './model-router'
import { executeModelCall } from './model-executor'

export interface OutcomeTracking {
  runId: string
  goalId?: string
  userId: string
  outcomeContract: OutcomeContract
  status: 'tracking' | 'verifying' | 'achieved' | 'adjusting' | 'abandoned'
  progress: {
    completedCriteria: string[]
    remainingCriteria: string[]
    progressPercentage: number
  }
  verificationAttempts: number
  strategyAdjustments: StrategyAdjustment[]
  lastChecked: string
  nextCheck?: string
}

export interface StrategyAdjustment {
  timestamp: string
  reason: string
  originalStrategy: string
  adjustedStrategy: string
  outcome: 'success' | 'pending' | 'failed'
  diagnosis?: FailureDiagnosis // PHASE I: Enhanced diagnosis
}

export interface FailureDiagnosis {
  rootCause: string
  contributingFactors: string[]
  severity: 'low' | 'medium' | 'high' | 'critical'
  canRetry: boolean
  retryStrategy: 'immediate' | 'delayed' | 'assisted' | 'delegated'
  estimatedSuccessProbability: number // 0.0 - 1.0
  recommendedActions: string[]
}

/**
 * Start tracking outcome for a task
 */
export async function startOutcomeTracking(
  runId: string,
  userId: string,
  outcomeContract: OutcomeContract,
  goalId?: string
): Promise<OutcomeTracking> {
  const supabase = await createClient()

  const tracking: OutcomeTracking = {
    runId,
    goalId,
    userId,
    outcomeContract,
    status: 'tracking',
    progress: {
      completedCriteria: [],
      remainingCriteria: outcomeContract.acceptanceCriteria,
      progressPercentage: 0,
    },
    verificationAttempts: 0,
    strategyAdjustments: [],
    lastChecked: new Date().toISOString(),
  }

  // Store tracking in run metadata
  try {
    const { data: run } = await supabase
      .from('execution_runs')
      .select('metadata')
      .eq('id', runId)
      .single()

    const metadata = run?.metadata || {}
    metadata.outcomeTracking = tracking

    await supabase
      .from('execution_runs')
      .update({ metadata })
      .eq('id', runId)

    // Schedule follow-through if needed
    if (
      outcomeContract.completionMethod === 'user_verifiable' ||
      outcomeContract.completionMethod === 'third_party_verifiable'
    ) {
      await scheduleFollowThrough(runId, outcomeContract)
    }
  } catch (error) {
    console.warn('Failed to start outcome tracking:', error)
  }

  return tracking
}

/**
 * Update outcome tracking progress
 */
export async function updateOutcomeProgress(
  runId: string,
  completedCriteria: string[]
): Promise<void> {
  const supabase = await createClient()

  try {
    const { data: run } = await supabase
      .from('execution_runs')
      .select('metadata')
      .eq('id', runId)
      .single()

    if (!run?.metadata?.outcomeTracking) {
      return
    }

    const tracking: OutcomeTracking = run.metadata.outcomeTracking
    const allCriteria = tracking.outcomeContract.acceptanceCriteria
    const remainingCriteria = allCriteria.filter(c => !completedCriteria.includes(c))

    tracking.progress = {
      completedCriteria: [...new Set([...tracking.progress.completedCriteria, ...completedCriteria])],
      remainingCriteria,
      progressPercentage: Math.round(
        (completedCriteria.length / allCriteria.length) * 100
      ),
    }
    tracking.lastChecked = new Date().toISOString()

    // Update status if all criteria met
    if (remainingCriteria.length === 0) {
      tracking.status = 'achieved'
    }

    if (!run) {
      throw new Error(`Run ${runId} not found`)
    }
    const metadata = run.metadata || {}
    metadata.outcomeTracking = tracking

    await supabase
      .from('execution_runs')
      .update({ metadata })
      .eq('id', runId)
  } catch (error) {
    console.warn('Failed to update outcome progress:', error)
  }
}

/**
 * Verify if outcome was actually achieved (PHASE I: Enhanced with automatic retry/assist)
 */
export async function verifyOutcomeAchievement(
  runId: string,
  goalId: string,
  userId: string,
  intentText: string,
  events: any[]
): Promise<{
  achieved: boolean
  status: OutcomeStatus
  reason?: string
  needsStrategyAdjustment: boolean
  shouldRetry?: boolean // PHASE I: Auto-retry recommendation
  shouldAssist?: boolean // PHASE I: Assist recommendation
}> {
  const supabase = await createClient()

  // Get outcome tracking
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata')
    .eq('id', runId)
    .single()

  const tracking: OutcomeTracking | undefined = run?.metadata?.outcomeTracking

  // Verify outcome using existing verification logic
  const verification = await verifyOutcome(goalId, runId, userId, intentText, events)
  
  // Check if outcome contract is satisfied
  const contractSatisfied = tracking
    ? isOutcomeContractSatisfied(tracking.outcomeContract)
    : { satisfied: false, completedCriteria: [], remainingCriteria: [] }

  // Check if outcome is met based on intent
  const outcomeMet = await checkOutcomeMet(goalId, intentText, events)

  const achieved = 
    verification.status === 'success' &&
    contractSatisfied.satisfied &&
    outcomeMet.met

  // Update tracking status
  if (tracking) {
    tracking.status = achieved ? 'achieved' : 'verifying'
    tracking.verificationAttempts += 1
    tracking.lastChecked = new Date().toISOString()

    // PHASE I: Schedule next check if not achieved
    if (!achieved) {
      const hoursUntilNextCheck = Math.min(24, Math.pow(2, tracking.verificationAttempts)) // Exponential backoff
      const nextCheck = new Date()
      nextCheck.setHours(nextCheck.getHours() + hoursUntilNextCheck)
      tracking.nextCheck = nextCheck.toISOString()
    }

    if (!run) {
      throw new Error(`Run ${runId} not found`)
    }
    const metadata = run.metadata || {}
    metadata.outcomeTracking = tracking

    await supabase
      .from('execution_runs')
      .update({ metadata })
      .eq('id', runId)
  }

  // PHASE I: Determine if strategy adjustment is needed with enhanced logic
  const needsStrategyAdjustment = 
    !achieved &&
    verification.status !== 'pending' &&
    verification.status !== 'success' &&
    (!tracking || tracking.strategyAdjustments.length < 3) // Max 3 adjustments

  // PHASE I: Determine if we should retry or assist
  let shouldRetry = false
  let shouldAssist = false

  if (!achieved && tracking && needsStrategyAdjustment) {
    // Check if we can diagnose and retry
    if (verification.status === 'failed' || verification.status === 'partial') {
      // Get the last adjustment to check diagnosis
      const lastAdjustment = tracking.strategyAdjustments[tracking.strategyAdjustments.length - 1]
      
      if (lastAdjustment?.diagnosis) {
        shouldRetry = lastAdjustment.diagnosis.canRetry && 
                      lastAdjustment.diagnosis.retryStrategy === 'immediate' &&
                      lastAdjustment.diagnosis.estimatedSuccessProbability > 0.6
        
        shouldAssist = lastAdjustment.diagnosis.retryStrategy === 'assisted' ||
                      (lastAdjustment.diagnosis.retryStrategy === 'delayed' && 
                       lastAdjustment.diagnosis.estimatedSuccessProbability < 0.5)
      } else {
        // No diagnosis yet, default to retry if not too many attempts
        shouldRetry = tracking.verificationAttempts < 2
      }
    }
  }

  return {
    achieved,
    status: verification.status,
    reason: outcomeMet.reason || verification.notes,
    needsStrategyAdjustment,
    shouldRetry, // PHASE I: Auto-retry recommendation
    shouldAssist, // PHASE I: Assist recommendation
  }
}

/**
 * Diagnose failure (PHASE I: Enhanced diagnosis)
 */
export async function diagnoseFailure(
  runId: string,
  originalPlan: ExecutionPlan,
  failureReason: string,
  outcomeContract: OutcomeContract,
  events: any[] = []
): Promise<FailureDiagnosis> {
  const modelSelection = await selectModel({
    mode: 'THINK',
    domain: 'general',
    difficultyScore: 0.7,
    budgetPolicy: 'moderate',
    userPreference: 'balanced',
  })

  const prompt = `Diagnose why this outcome was not achieved.

Outcome Goal: "${outcomeContract.outcomeGoal}"
Failure Reason: "${failureReason}"

Original Plan:
${JSON.stringify(originalPlan, null, 2)}

Acceptance Criteria:
${outcomeContract.acceptanceCriteria.map(c => `- ${c}`).join('\n')}

${events.length > 0 ? `Execution Events:\n${JSON.stringify(events.slice(-5), null, 2)}` : ''}

Analyze:
1. Root cause of failure
2. Contributing factors
3. Severity (low/medium/high/critical)
4. Can we retry? (yes/no)
5. Best retry strategy (immediate/delayed/assisted/delegated)
6. Estimated success probability (0.0-1.0)
7. Recommended actions

Return ONLY valid JSON:
{
  "rootCause": "...",
  "contributingFactors": ["...", "..."],
  "severity": "low|medium|high|critical",
  "canRetry": true/false,
  "retryStrategy": "immediate|delayed|assisted|delegated",
  "estimatedSuccessProbability": 0.0-1.0,
  "recommendedActions": ["...", "..."]
}`

  try {
    const result = await executeModelCall(modelSelection, {
      messages: [
        {
          role: 'system',
          content: 'You are a failure diagnostician. Analyze failures deeply and provide actionable diagnosis. Return only valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      maxTokens: 1000,
    })

    const content = result.content.trim()
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]) as FailureDiagnosis
    }
  } catch (error) {
    console.warn('Failure diagnosis failed:', error)
  }

  // Fallback diagnosis
  return {
    rootCause: failureReason,
    contributingFactors: ['Unknown factors'],
    severity: 'medium',
    canRetry: true,
    retryStrategy: 'delayed',
    estimatedSuccessProbability: 0.5,
    recommendedActions: ['Review failure reason', 'Adjust strategy'],
  }
}

/**
 * Adjust strategy if outcome not achieved (PHASE I: Enhanced with diagnosis)
 */
export async function adjustStrategyForOutcome(
  runId: string,
  originalPlan: ExecutionPlan,
  failureReason: string,
  outcomeContract: OutcomeContract,
  events: any[] = []
): Promise<{
  adjusted: boolean
  newPlan?: ExecutionPlan
  adjustment?: StrategyAdjustment
  diagnosis?: FailureDiagnosis
}> {
  const supabase = await createClient()

  // Get current tracking
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata')
    .eq('id', runId)
    .single()

  const tracking: OutcomeTracking | undefined = run?.metadata?.outcomeTracking

  // Check if we've already adjusted too many times
  if (tracking && tracking.strategyAdjustments.length >= 3) {
    return {
      adjusted: false,
    }
  }

  // PHASE I: Diagnose failure first
  const diagnosis = await diagnoseFailure(runId, originalPlan, failureReason, outcomeContract, events)

  // If diagnosis says we can't retry, don't adjust
  if (!diagnosis.canRetry) {
    if (tracking) {
      tracking.status = 'abandoned'
    if (!run) {
      throw new Error(`Run ${runId} not found`)
    }
    const metadata = run.metadata || {}
    metadata.outcomeTracking = tracking
      await supabase
        .from('execution_runs')
        .update({ metadata })
        .eq('id', runId)
    }
    return {
      adjusted: false,
      diagnosis,
    }
  }

  // Generate adjusted strategy using LLM
  const modelSelection = await selectModel({
    mode: 'PREPARE',
    domain: 'general',
    difficultyScore: 0.7,
    budgetPolicy: 'moderate',
    userPreference: 'balanced',
  })

  const prompt = `The original strategy failed to achieve the outcome. Adjust the strategy based on the diagnosis.

Outcome Goal: "${outcomeContract.outcomeGoal}"
Failure Reason: "${failureReason}"

Diagnosis:
- Root Cause: ${diagnosis.rootCause}
- Contributing Factors: ${diagnosis.contributingFactors.join(', ')}
- Severity: ${diagnosis.severity}
- Retry Strategy: ${diagnosis.retryStrategy}
- Success Probability: ${diagnosis.estimatedSuccessProbability}
- Recommended Actions: ${diagnosis.recommendedActions.join(', ')}

Original Plan:
${JSON.stringify(originalPlan, null, 2)}

Acceptance Criteria:
${outcomeContract.acceptanceCriteria.map(c => `- ${c}`).join('\n')}

Generate an adjusted plan that:
1. Addresses the root cause
2. Incorporates recommended actions
3. Uses the retry strategy (${diagnosis.retryStrategy})
4. Still works toward the outcome goal

Return JSON with adjusted plan (same structure as original plan):
{
  "steps": [...],
  "requiredIntegrations": [...],
  "canExecuteFully": true/false,
  "simulationCount": 0
}`

  try {
    const result = await executeModelCall(modelSelection, {
      messages: [
        {
          role: 'system',
          content: 'You are a strategy adjuster. Generate adjusted plans that address failures while maintaining outcome focus. Return only valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      maxTokens: 2000,
    })

    const content = result.content.trim()
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      return { adjusted: false, diagnosis }
    }

    const parsed = JSON.parse(jsonMatch[0])
    const newPlan = parsed as ExecutionPlan

    // Create adjustment record with diagnosis
    const adjustment: StrategyAdjustment = {
      timestamp: new Date().toISOString(),
      reason: failureReason,
      originalStrategy: JSON.stringify(originalPlan),
      adjustedStrategy: JSON.stringify(newPlan),
      outcome: 'pending',
      diagnosis, // PHASE I: Include diagnosis
    }

    // Update tracking
    if (tracking) {
      tracking.strategyAdjustments.push(adjustment)
      tracking.status = 'adjusting'
      tracking.lastChecked = new Date().toISOString()

    if (!run) {
      throw new Error(`Run ${runId} not found`)
    }
    const metadata = run.metadata || {}
    metadata.outcomeTracking = tracking

      await supabase
        .from('execution_runs')
        .update({ metadata })
        .eq('id', runId)
    }

    return {
      adjusted: true,
      newPlan,
      adjustment,
      diagnosis,
    }
  } catch (error) {
    console.warn('Strategy adjustment failed:', error)
    return { adjusted: false, diagnosis }
  }
}

/**
 * Check and process follow-up verification
 */
export async function processFollowUpVerification(
  runId: string
): Promise<{
  needsFollowUp: boolean
  message?: string
  action?: 'verify' | 'adjust' | 'complete'
}> {
  // Check if follow-through is needed
  const followThrough = await checkFollowThrough(runId)

  if (!followThrough.needsCheck) {
    return { needsFollowUp: false }
  }

  const supabase = await createClient()

  // Get outcome tracking
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata, user_id, goal_id')
    .eq('id', runId)
    .single()

  const tracking: OutcomeTracking | undefined = run?.metadata?.outcomeTracking

  if (!tracking) {
    return { needsFollowUp: false }
  }

  // If outcome is achieved, mark as complete
  if (tracking.status === 'achieved') {
    return {
      needsFollowUp: true,
      message: 'Outcome achieved! Task complete.',
      action: 'complete',
    }
  }

  // If still tracking, ask for verification
  if (tracking.status === 'tracking' || tracking.status === 'verifying') {
    return {
      needsFollowUp: true,
      message: followThrough.message || `Did "${tracking.outcomeContract.outcomeGoal}" get done?`,
      action: 'verify',
    }
  }

  // If adjusting, suggest new approach
  if (tracking.status === 'adjusting' && tracking.strategyAdjustments.length > 0) {
    const lastAdjustment = tracking.strategyAdjustments[tracking.strategyAdjustments.length - 1]
    return {
      needsFollowUp: true,
      message: `I adjusted the approach because: ${lastAdjustment.reason}. Should I try the new strategy?`,
      action: 'adjust',
    }
  }

  return { needsFollowUp: false }
}

/**
 * Record user response to follow-up verification
 */
export async function recordFollowUpResponse(
  runId: string,
  response: 'completed' | 'not_yet' | 'change_approach' | 'try_adjusted'
): Promise<void> {
  const supabase = await createClient()

  // Record in follow-through system
  if (response === 'completed' || response === 'not_yet' || response === 'change_approach') {
    await recordFollowThroughResponse(
      runId,
      response as 'completed' | 'not_yet' | 'change_approach'
    )
  }

  // Update outcome tracking
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata')
    .eq('id', runId)
    .single()

  const tracking: OutcomeTracking | undefined = run?.metadata?.outcomeTracking

  if (tracking) {
    if (response === 'completed') {
      tracking.status = 'achieved'
      tracking.progress.progressPercentage = 100
      tracking.progress.completedCriteria = tracking.outcomeContract.acceptanceCriteria
      tracking.progress.remainingCriteria = []
    } else if (response === 'change_approach' || response === 'try_adjusted') {
      tracking.status = 'adjusting'
    }

    tracking.lastChecked = new Date().toISOString()

    if (!run) {
      throw new Error(`Run ${runId} not found`)
    }
    const metadata = run.metadata || {}
    metadata.outcomeTracking = tracking

    await supabase
      .from('execution_runs')
      .update({ metadata })
      .eq('id', runId)
  }
}

/**
 * Get outcome tracking status
 */
export async function getOutcomeTrackingStatus(
  runId: string
): Promise<OutcomeTracking | null> {
  const supabase = await createClient()

  try {
    const { data: run } = await supabase
      .from('execution_runs')
      .select('metadata')
      .eq('id', runId)
      .single()

    return run?.metadata?.outcomeTracking || null
  } catch (error) {
    console.warn('Failed to get outcome tracking status:', error)
    return null
  }
}
