/**
 * Enhanced Initiative Engine
 * 
 * LAW: After completing any task, identify what's still missing and continue automatically.
 * Ask at most one confirmation if irreversible. Otherwise proceed.
 * 
 * No waiting for the user.
 */

import { RouterOutput } from './router'
import { ExecutionPlanCanonical } from './types/canonical'
import { OutcomeContract } from './outcome-contracts'
import { getOpenAIClient } from '@/lib/openai'
import { createClient } from '@/lib/supabase/server'

export interface InitiativeAction {
  shouldContinue: boolean
  nextTask: string
  requiresConfirmation: boolean
  confidence: number
  reasoning: string
}

/**
 * Analyze what's missing after task completion and continue automatically
 */
export async function analyzeMissingWork(
  completedTask: string,
  outcomeContract: OutcomeContract,
  executionResult: any,
  userId: string
): Promise<InitiativeAction | null> {
  const openai = getOpenAIClient()

  const prompt = `After completing a task, analyze what's still missing and determine if the system should continue automatically.

Completed Task: "${completedTask}"
Outcome Goal: "${outcomeContract.outcomeGoal}"
Acceptance Criteria: ${JSON.stringify(outcomeContract.acceptanceCriteria)}
Execution Result: ${JSON.stringify(executionResult).substring(0, 500)}

CRITICAL RULES:
1. If outcome is clearly achieved → return shouldContinue: false
2. If outcome is partially achieved → identify what's missing and continue
3. If outcome requires follow-up work → continue automatically
4. Only require confirmation if action is irreversible (e.g., sending emails, making payments)
5. Otherwise proceed without asking

Return JSON:
{
  "shouldContinue": true/false,
  "nextTask": "Specific next action to take",
  "requiresConfirmation": true/false,
  "confidence": 0.0-1.0,
  "reasoning": "Why this continuation is needed"
}

Examples:
- Task: "Create a business plan" → Missing: "Set up Stripe account" → Continue: true, Confirmation: false
- Task: "Send email to 10 leads" → Missing: "Follow up in 3 days" → Continue: true, Confirmation: false
- Task: "Create landing page" → Missing: "Send to 50 prospects" → Continue: true, Confirmation: true (irreversible)`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an initiative analyzer. Identify missing work and continue automatically.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    
    if (result.shouldContinue && result.confidence > 0.7) {
      return {
        shouldContinue: true,
        nextTask: result.nextTask,
        requiresConfirmation: result.requiresConfirmation || false,
        confidence: result.confidence,
        reasoning: result.reasoning,
      }
    }

    return null
  } catch (error) {
    console.warn('Initiative analysis failed:', error)
    return null
  }
}

/**
 * Execute initiative action automatically
 */
export async function executeInitiativeAction(
  action: InitiativeAction,
  userId: string,
  runId: string
): Promise<void> {
  const supabase = await createClient()

  // If requires confirmation, create approval request
  if (action.requiresConfirmation) {
    await supabase.from('approval_requests').insert({
      user_id: userId,
      run_id: runId,
      action_type: 'initiative_continuation',
      action_description: action.nextTask,
      requires_approval: true,
      status: 'pending',
      metadata: {
        reasoning: action.reasoning,
        confidence: action.confidence,
      },
    })

    // Emit event for UI to show approval request
    await supabase.from('execution_events').insert({
      run_id: runId,
      user_id: userId,
      event_type: 'approval_required',
      message: `Continuing automatically: ${action.nextTask}`,
      metadata: {
        action: action.nextTask,
        reasoning: action.reasoning,
      },
    })

    return
  }

  // Otherwise, continue automatically
  // Create a new task/run for the continuation
  const { data: goal } = await supabase
    .from('goals')
    .insert({
      user_id: userId,
      goal_type: 'custom',
      input: {
        intent: action.nextTask,
        source: 'initiative_continuation',
        parent_run_id: runId,
      },
      status: 'pending',
    })
    .select()
    .single()

  if (goal) {
    // Trigger execution
    await supabase.from('execution_runs').insert({
      goal_id: goal.id,
      user_id: userId,
      status: 'running',
      metadata: {
        initiative_continuation: true,
        parent_run_id: runId,
        reasoning: action.reasoning,
      },
    })

    // Emit event
    await supabase.from('execution_events').insert({
      run_id: goal.id,
      user_id: userId,
      event_type: 'initiative_continued',
      message: `Continuing automatically: ${action.nextTask}`,
      metadata: {
        action: action.nextTask,
        reasoning: action.reasoning,
      },
    })
  }
}

/**
 * Check if outcome is achieved and continue if needed
 */
export async function checkAndContinueAfterCompletion(
  runId: string,
  userId: string,
  outcomeContract: OutcomeContract,
  executionResult: any
): Promise<void> {
  // Check if outcome is fully achieved
  const isAchieved = outcomeContract.acceptanceCriteria.every(criterion => {
    // Simple check - can be enhanced with actual verification
    return executionResult?.completedCriteria?.includes(criterion) || false
  })

  if (isAchieved) {
    return // Outcome achieved, no continuation needed
  }

  // Analyze what's missing
  const initiative = await analyzeMissingWork(
    executionResult?.task || 'Completed task',
    outcomeContract,
    executionResult,
    userId
  )

  if (initiative && initiative.shouldContinue) {
    await executeInitiativeAction(initiative, userId, runId)
  }
}
