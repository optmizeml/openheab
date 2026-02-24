/**
 * PHASE I: Universal Completion Guarantee
 * 
 * For every task, the system must end with:
 * - A defined "done" state
 * - Proof or honest limitation
 * - Clear next step
 * - Optional follow-through reminder
 * 
 * No task may end vaguely.
 */

import { getOpenAIClient } from '@/lib/openai'
import type { RouterOutput } from './router'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'

export interface CompletionState {
  taskId: string
  status: 'completed' | 'partial' | 'failed' | 'limited'
  doneState: string
  proof?: {
    type: 'proof' | 'limitation'
    content: string
    evidence?: any
  }
  nextStep?: {
    description: string
    action?: string
    optional: boolean
  }
  followThrough?: {
    reminder: string
    scheduledFor?: string
  }
}

/**
 * Generate completion state for a task
 */
export async function generateCompletionState(
  taskId: string,
  routerOutput: RouterOutput,
  plan?: ExecutionPlanCanonical,
  executionResult?: {
    success: boolean
    completedSteps: string[]
    failedSteps: string[]
    proof?: any
  }
): Promise<CompletionState> {
  const openai = getOpenAIClient()

  // Determine status
  let status: 'completed' | 'partial' | 'failed' | 'limited' = 'completed'
  if (executionResult) {
    if (executionResult.success && executionResult.failedSteps.length === 0) {
      status = 'completed'
    } else if (executionResult.success && executionResult.failedSteps.length > 0) {
      status = 'partial'
    } else {
      status = 'failed'
    }
  } else if (routerOutput.mode === 'THINK') {
    status = 'completed' // THINK mode always completes
  } else {
    status = 'limited' // PREPARE mode is limited (no execution)
  }

  // Generate done state description
  const doneState = await generateDoneState(routerOutput, plan, executionResult)

  // Generate proof or limitation
  const proof = await generateProofOrLimitation(routerOutput, plan, executionResult)

  // Generate next step
  const nextStep = await generateNextStep(routerOutput, plan, executionResult)

  // Generate follow-through reminder if needed
  const followThrough = await generateFollowThrough(routerOutput, plan, executionResult)

  return {
    taskId,
    status,
    doneState,
    proof,
    nextStep,
    followThrough,
  }
}

/**
 * Generate done state description
 */
async function generateDoneState(
  routerOutput: RouterOutput,
  plan?: ExecutionPlanCanonical,
  executionResult?: {
    success: boolean
    completedSteps: string[]
    failedSteps: string[]
    proof?: any
  }
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Describe the "done" state for this task:

Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}
${plan ? `Plan: ${plan.steps.map(s => s.description).join(', ')}` : ''}
${executionResult ? `Result: ${executionResult.success ? 'Success' : 'Failed'}, Completed: ${executionResult.completedSteps.length}, Failed: ${executionResult.failedSteps.length}` : ''}

Return a clear, specific description of what "done" means for this task. Be honest about limitations.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a completion state generator. Be clear and honest about what was accomplished.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.3,
      max_tokens: 200,
    })

    return response.choices[0]?.message?.content || 'Task completed.'
  } catch (error) {
    console.warn('Done state generation failed:', error)
    return 'Task completed.'
  }
}

/**
 * Generate proof or limitation
 */
async function generateProofOrLimitation(
  routerOutput: RouterOutput,
  plan?: ExecutionPlanCanonical,
  executionResult?: {
    success: boolean
    completedSteps: string[]
    failedSteps: string[]
    proof?: any
  }
): Promise<{
  type: 'proof' | 'limitation'
  content: string
  evidence?: any
}> {
  if (executionResult?.proof) {
    return {
      type: 'proof',
      content: 'Execution completed with proof.',
      evidence: executionResult.proof,
    }
  }

  if (routerOutput.mode === 'THINK') {
    return {
      type: 'limitation',
      content: 'This was a thinking task - no execution occurred.',
    }
  }

  if (routerOutput.mode === 'PREPARE') {
    return {
      type: 'limitation',
      content: 'This was a planning task - no execution occurred. Review the plan and approve to execute.',
    }
  }

  if (executionResult && !executionResult.success) {
    return {
      type: 'limitation',
      content: `Task partially completed. ${executionResult.completedSteps.length} steps succeeded, ${executionResult.failedSteps.length} steps failed.`,
      evidence: {
        completedSteps: executionResult.completedSteps,
        failedSteps: executionResult.failedSteps,
      },
    }
  }

  return {
    type: 'limitation',
    content: 'Task status unknown.',
  }
}

/**
 * Generate next step
 */
async function generateNextStep(
  routerOutput: RouterOutput,
  plan?: ExecutionPlanCanonical,
  executionResult?: {
    success: boolean
    completedSteps: string[]
    failedSteps: string[]
    proof?: any
  }
): Promise<{
  description: string
  action?: string
  optional: boolean
}> {
  const openai = getOpenAIClient()

  const prompt = `Suggest the next step for this task:

Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}
${plan ? `Plan: ${plan.steps.map(s => s.description).join(', ')}` : ''}
${executionResult ? `Result: ${executionResult.success ? 'Success' : 'Failed'}, Completed: ${executionResult.completedSteps.length}, Failed: ${executionResult.failedSteps.length}` : ''}

Return JSON:
{
  "description": "clear next step description",
  "action": "optional action verb",
  "optional": true/false
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a next step generator. Provide clear, actionable next steps.',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    return {
      description: result.description || 'Review the results.',
      action: result.action,
      optional: result.optional || false,
    }
  } catch (error) {
    console.warn('Next step generation failed:', error)
    return {
      description: 'Review the results.',
      optional: true,
    }
  }
}

/**
 * Generate follow-through reminder
 */
async function generateFollowThrough(
  routerOutput: RouterOutput,
  plan?: ExecutionPlanCanonical,
  executionResult?: {
    success: boolean
    completedSteps: string[]
    failedSteps: string[]
    proof?: any
  }
): Promise<{
  reminder: string
  scheduledFor?: string
} | undefined> {
  // Only generate follow-through for certain task types
  if (routerOutput.mode === 'THINK') {
    return undefined // No follow-through needed for thinking tasks
  }

  if (routerOutput.mode === 'PREPARE') {
    return {
      reminder: 'Review the plan and approve to execute when ready.',
      scheduledFor: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // 24 hours
    }
  }

  if (executionResult && executionResult.failedSteps.length > 0) {
    return {
      reminder: 'Some steps failed. Review and retry failed steps.',
      scheduledFor: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(), // 2 hours
    }
  }

  // Check if task type suggests follow-up needed
  if (routerOutput.domain === 'client_acquisition' || routerOutput.domain === 'sales') {
    return {
      reminder: 'Follow up on responses and track results.',
      scheduledFor: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(), // 3 days
    }
  }

  return undefined
}

/**
 * Format completion message for user
 */
export function formatCompletionMessage(state: CompletionState): string {
  let message = `✅ **Task ${state.status === 'completed' ? 'Completed' : state.status === 'partial' ? 'Partially Completed' : state.status === 'failed' ? 'Failed' : 'Limited'}**\n\n`
  message += `${state.doneState}\n\n`

  if (state.proof) {
    if (state.proof.type === 'proof') {
      message += `**Proof:** ${state.proof.content}\n\n`
    } else {
      message += `**Note:** ${state.proof.content}\n\n`
    }
  }

  if (state.nextStep) {
    message += `**Next Step:** ${state.nextStep.description}\n\n`
  }

  if (state.followThrough) {
    message += `**Reminder:** ${state.followThrough.reminder}\n\n`
  }

  return message
}
