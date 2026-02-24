/**
 * PHASE 2: Relevance Gate
 * 
 * Prevents "wrong task" execution by ensuring:
 * - Every step must quote ("ground") a phrase from user request
 * - Content requests (write/draft/script) never include send/post/submit
 * - Execution steps require explicit user intent
 */

import { RouterOutputCanonical, ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'
import { getOpenAIClient } from '@/lib/openai'

export interface RelevanceCheck {
  passed: boolean
  reason?: string
  autoFixSuggestions?: string[]
  groundedSteps?: number // How many steps are grounded
  totalSteps?: number
}

export interface RelevanceGateResult {
  passed: boolean
  reason?: string
  autoFix?: {
    suggestedMode?: 'THINK' | 'PREPARE' | 'EXECUTE'
    suggestedPlan?: ExecutionPlanCanonical
    clarificationQuestion?: string
    clarificationOptions?: Array<{ label: string; value: string }>
  }
  groundedSteps: number
  totalSteps: number
}

/**
 * Check relevance of plan steps against user request
 */
export async function checkRelevance(
  userRequest: string,
  routerOutput: RouterOutputCanonical,
  plan?: ExecutionPlanCanonical,
  clarifierAnswers?: Record<string, string>
): Promise<RelevanceGateResult> {
  // Rule 1: Content verbs check
  const contentVerbs = ['write', 'draft', 'script', 'plan', 'explain', 'create', 'generate', 'make']
  const hasContentVerb = contentVerbs.some(verb => 
    userRequest.toLowerCase().includes(verb)
  )
  
  // Rule 2: Execution verbs check
  const executionVerbs = ['send', 'post', 'submit', 'book', 'schedule', 'apply', 'execute', 'run', 'do it']
  const hasExecutionVerb = executionVerbs.some(verb => 
    userRequest.toLowerCase().includes(verb)
  )
  
  // If content verb but no execution verb, check plan for execution steps
  if (hasContentVerb && !hasExecutionVerb && plan) {
    const hasExecutionSteps = plan.steps.some(step => {
      const actionType = step.action?.type || ''
      const actionTypeLower = actionType.toLowerCase()
      const descriptionLower = (step.description || '').toLowerCase()
      const titleLower = (step.title || '').toLowerCase()
      return actionTypeLower.includes('send') ||
             actionTypeLower.includes('post') ||
             actionTypeLower.includes('submit') ||
             actionTypeLower.includes('book') ||
             descriptionLower.includes('send') ||
             descriptionLower.includes('post') ||
             descriptionLower.includes('submit') ||
             descriptionLower.includes('book') ||
             titleLower.includes('send') ||
             titleLower.includes('post') ||
             titleLower.includes('submit') ||
             titleLower.includes('book')
    })
    
    if (hasExecutionSteps) {
      return {
        passed: false,
        reason: 'Content request (write/draft/script) should not include execution steps (send/post/submit)',
        autoFix: {
          suggestedMode: 'THINK',
          clarificationQuestion: 'Do you want me to just write it, or also send it?',
          clarificationOptions: [
            { label: 'Just write it', value: 'write_only' },
            { label: 'Write and send it', value: 'write_and_send' },
          ],
        },
        groundedSteps: 0,
        totalSteps: plan.steps.length,
      }
    }
  }
  
  // Rule 3: Grounding check - every step must reference user request or clarifier answer
  if (plan) {
    const groundingResult = await checkStepGrounding(
      userRequest,
      plan.steps,
      clarifierAnswers
    )
    
    if (!groundingResult.passed) {
      return {
        passed: false,
        reason: groundingResult.reason || 'Some steps are not grounded in user request',
        autoFix: {
          suggestedPlan: await regeneratePlanWithGrounding(
            userRequest,
            routerOutput,
            plan,
            clarifierAnswers
          ),
        },
        groundedSteps: groundingResult.groundedSteps || 0,
        totalSteps: plan.steps.length,
      }
    }
    
    return {
      passed: true,
      groundedSteps: groundingResult.groundedSteps || plan.steps.length,
      totalSteps: plan.steps.length,
    }
  }
  
  // If no plan, check router output relevance
  if (routerOutput.mode === 'EXECUTE' && !hasExecutionVerb) {
    return {
      passed: false,
      reason: 'EXECUTE mode requires explicit execution intent (send/post/execute)',
      autoFix: {
        suggestedMode: 'PREPARE',
        clarificationQuestion: 'Do you want me to prepare a plan, or execute it?',
        clarificationOptions: [
          { label: 'Just prepare a plan', value: 'prepare' },
          { label: 'Execute it for me', value: 'execute' },
        ],
      },
      groundedSteps: 0,
      totalSteps: 0,
    }
  }
  
  return {
    passed: true,
    groundedSteps: 0,
    totalSteps: 0,
  }
}

/**
 * Check if steps are grounded in user request
 */
async function checkStepGrounding(
  userRequest: string,
  steps: PlanStepCanonical[],
  clarifierAnswers?: Record<string, string>
): Promise<RelevanceCheck> {
  const openai = getOpenAIClient()
  
  // Combine user request and clarifier answers
  const fullContext = [
    userRequest,
    ...(clarifierAnswers ? Object.values(clarifierAnswers) : []),
  ].join(' ')
  
  let groundedCount = 0
  
  for (const step of steps) {
    // Check if step references user request
    const actionType = step.action?.type || ''
    const stepText = `${actionType} - ${step.description || step.title || ''}`
    const prompt = `Does this step reference or relate to the user's request?

User Request: "${fullContext}"

Step: "${stepText}"

Answer with only "yes" or "no".`
    
    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are a relevance checker. Answer only "yes" or "no".',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0,
        max_tokens: 10,
      })
      
      const answer = response.choices[0]?.message?.content?.toLowerCase().trim()
      if (answer === 'yes') {
        groundedCount++
      }
    } catch (error) {
      // If check fails, assume grounded (fail open)
      groundedCount++
    }
  }
  
  const allGrounded = groundedCount === steps.length
  
  return {
    passed: allGrounded,
    reason: allGrounded
      ? undefined
      : `${steps.length - groundedCount} steps are not grounded in user request`,
    groundedSteps: groundedCount,
    totalSteps: steps.length,
  }
}

/**
 * Regenerate plan with stronger grounding constraints
 */
async function regeneratePlanWithGrounding(
  userRequest: string,
  routerOutput: RouterOutputCanonical,
  originalPlan: ExecutionPlanCanonical,
  clarifierAnswers?: Record<string, string>
): Promise<ExecutionPlanCanonical> {
  const openai = getOpenAIClient()
  
  const fullContext = [
    userRequest,
    ...(clarifierAnswers ? Object.values(clarifierAnswers) : []),
  ].join(' ')
  
  const prompt = `Regenerate this execution plan ensuring EVERY step directly references the user's request.

User Request: "${fullContext}"

Original Plan:
${JSON.stringify(originalPlan, null, 2)}

Requirements:
1. Every step must quote or reference a specific phrase from the user request
2. Remove any steps that don't directly relate to the user's request
3. Keep the same structure and format

Return ONLY a valid JSON object matching the ExecutionPlanCanonical format.`
  
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are a plan generator. Return only valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      response_format: { type: 'json_object' },
    })
    
    const content = response.choices[0]?.message?.content
    if (content) {
      const regenerated = JSON.parse(content)
      return regenerated as ExecutionPlanCanonical
    }
  } catch (error) {
    console.warn('Failed to regenerate plan with grounding:', error)
  }
  
  // Fallback: return original plan with warning
  return originalPlan
}

/**
 * Quick relevance check (deterministic, no LLM)
 */
export function quickRelevanceCheck(
  userRequest: string,
  routerOutput: RouterOutputCanonical,
  plan?: ExecutionPlanCanonical
): RelevanceCheck {
  const lowerRequest = userRequest.toLowerCase()
  
  // Check for content verbs
  const contentVerbs = ['write', 'draft', 'script', 'plan', 'explain', 'create', 'generate', 'make']
  const hasContentVerb = contentVerbs.some(verb => lowerRequest.includes(verb))
  
  // Check for execution verbs
  const executionVerbs = ['send', 'post', 'submit', 'book', 'schedule', 'apply', 'execute', 'run', 'do it']
  const hasExecutionVerb = executionVerbs.some(verb => lowerRequest.includes(verb))
  
  // Rule: Content request should not have execution steps
  if (hasContentVerb && !hasExecutionVerb && plan) {
    const hasExecutionSteps = plan.steps.some(step => {
      const actionType = step.action?.type || ''
      const stepLower = actionType.toLowerCase()
      const descriptionLower = (step.description || '').toLowerCase()
      const titleLower = (step.title || '').toLowerCase()
      return stepLower.includes('send') ||
             stepLower.includes('post') ||
             stepLower.includes('submit') ||
             stepLower.includes('book') ||
             descriptionLower.includes('send') ||
             descriptionLower.includes('post') ||
             descriptionLower.includes('submit') ||
             descriptionLower.includes('book') ||
             titleLower.includes('send') ||
             titleLower.includes('post') ||
             titleLower.includes('submit') ||
             titleLower.includes('book')
    })
    
    if (hasExecutionSteps) {
      return {
        passed: false,
        reason: 'Content request should not include execution steps',
        autoFixSuggestions: [
          'Remove execution steps from plan',
          'Change mode to THINK',
          'Ask user if they want to execute',
        ],
        groundedSteps: 0,
        totalSteps: plan.steps.length,
      }
    }
  }
  
  // Rule: EXECUTE mode requires execution verb
  if (routerOutput.mode === 'EXECUTE' && !hasExecutionVerb) {
    return {
      passed: false,
      reason: 'EXECUTE mode requires explicit execution intent',
      autoFixSuggestions: [
        'Change mode to PREPARE',
        'Ask user for execution confirmation',
      ],
      groundedSteps: 0,
      totalSteps: plan?.steps.length || 0,
    }
  }
  
  return {
    passed: true,
    groundedSteps: plan?.steps.length || 0,
    totalSteps: plan?.steps.length || 0,
  }
}
