/**
 * Meta-Reasoning & Self-Reflection
 * 
 * PHASE G — META-REASONING & SELF-REFLECTION
 * 
 * Before final output, silently verify:
 * - Understanding of real intent
 * - Correct mode
 * - Over-execution
 * - Instant value
 * 
 * If not → revise automatically.
 */

import { RouterOutput } from './router'
import { executeModelCall } from './model-executor'
import { selectModel } from './model-router'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'

export interface MetaReasoningCheck {
  understandingCorrect: boolean
  modeCorrect: boolean
  noOverExecution: boolean
  hasInstantValue: boolean
  passed: boolean
  issues: string[]
  recommendedActions: string[]
}

export interface MetaReasoningResult {
  passed: boolean
  checks: MetaReasoningCheck
  shouldRegenerate: boolean
  regenerationPrompt?: string
}

/**
 * Perform meta-reasoning check before final output
 */
export async function performMetaReasoning(
  userMessage: string,
  response: string | ExecutionPlanCanonical,
  routerOutput: RouterOutput,
  userId?: string
): Promise<MetaReasoningResult> {
  const checks: MetaReasoningCheck = {
    understandingCorrect: true,
    modeCorrect: true,
    noOverExecution: true,
    hasInstantValue: true,
    passed: true,
    issues: [],
    recommendedActions: [],
  }

  // Check 1: Understanding of real intent
  const understandingCheck = await checkUnderstanding(userMessage, response, routerOutput, userId)
  checks.understandingCorrect = understandingCheck.passed
  if (!understandingCheck.passed) {
    checks.issues.push(...understandingCheck.issues)
    checks.recommendedActions.push(...understandingCheck.recommendedActions)
  }

  // Check 2: Correct mode
  const modeCheck = await checkModeCorrectness(userMessage, response, routerOutput, userId)
  checks.modeCorrect = modeCheck.passed
  if (!modeCheck.passed) {
    checks.issues.push(...modeCheck.issues)
    checks.recommendedActions.push(...modeCheck.recommendedActions)
  }

  // Check 3: No over-execution
  const overExecutionCheck = await checkOverExecution(userMessage, response, routerOutput, userId)
  checks.noOverExecution = overExecutionCheck.passed
  if (!overExecutionCheck.passed) {
    checks.issues.push(...overExecutionCheck.issues)
    checks.recommendedActions.push(...overExecutionCheck.recommendedActions)
  }

  // Check 4: Instant value
  const instantValueCheck = await checkInstantValue(userMessage, response, routerOutput, userId)
  checks.hasInstantValue = instantValueCheck.passed
  if (!instantValueCheck.passed) {
    checks.issues.push(...instantValueCheck.issues)
    checks.recommendedActions.push(...instantValueCheck.recommendedActions)
  }

  checks.passed = 
    checks.understandingCorrect &&
    checks.modeCorrect &&
    checks.noOverExecution &&
    checks.hasInstantValue

  const shouldRegenerate = !checks.passed && checks.issues.length > 0

  let regenerationPrompt: string | undefined
  if (shouldRegenerate) {
    regenerationPrompt = generateRegenerationPrompt(userMessage, response, checks, routerOutput)
  }

  return {
    passed: checks.passed,
    checks,
    shouldRegenerate,
    regenerationPrompt,
  }
}

/**
 * Check if response demonstrates understanding of real intent
 */
async function checkUnderstanding(
  userMessage: string,
  response: string | ExecutionPlanCanonical,
  routerOutput: RouterOutput,
  userId?: string
): Promise<{ passed: boolean; issues: string[]; recommendedActions: string[] }> {
  const responseText = typeof response === 'string' ? response : JSON.stringify(response)

  // Heuristic check: response should address key terms from user message
  const userKeywords = extractKeywords(userMessage)
  const responseKeywords = extractKeywords(responseText)

  const keywordOverlap = userKeywords.filter(kw => 
    responseKeywords.some(rkw => rkw.toLowerCase().includes(kw.toLowerCase()) || kw.toLowerCase().includes(rkw.toLowerCase()))
  ).length

  const keywordMatchRatio = userKeywords.length > 0 ? keywordOverlap / userKeywords.length : 1.0

  // LLM-based check for deeper understanding
  const modelSelection = await selectModel({
    mode: 'THINK',
    domain: routerOutput.domain,
    difficultyScore: 0.5,
    budgetPolicy: 'moderate',
    userPreference: 'balanced',
  })

  const prompt = `Does this response demonstrate correct understanding of the user's intent?

User message: "${userMessage}"
Response: "${responseText.substring(0, 500)}"
Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}

Evaluate:
1. Does the response address what the user actually asked for?
2. Does it miss any key aspects of the request?
3. Does it misunderstand the intent?

Return ONLY valid JSON:
{
  "understood": boolean,
  "issues": ["issue1", "issue2"],
  "recommendedActions": ["action1", "action2"]
}`

  try {
    const result = await executeModelCall(modelSelection, {
      messages: [
        {
          role: 'system',
          content: 'You are a meta-reasoning system. Evaluate if the response demonstrates correct understanding. Return only valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      maxTokens: 300,
      userId,
    })

    const content = result.content.trim()
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      
      // Combine heuristic and LLM results
      const passed = parsed.understood && keywordMatchRatio > 0.5
      
      return {
        passed,
        issues: parsed.issues || [],
        recommendedActions: parsed.recommendedActions || [],
      }
    }
  } catch (error) {
    console.warn('Understanding check failed:', error)
  }

  // Fallback to heuristic
  return {
    passed: keywordMatchRatio > 0.5,
    issues: keywordMatchRatio <= 0.5 ? ['Response may not address all aspects of user request'] : [],
    recommendedActions: [],
  }
}

/**
 * Check if mode is correct for the response
 */
async function checkModeCorrectness(
  userMessage: string,
  response: string | ExecutionPlanCanonical,
  routerOutput: RouterOutput,
  userId?: string
): Promise<{ passed: boolean; issues: string[]; recommendedActions: string[] }> {
  const responseText = typeof response === 'string' ? response : JSON.stringify(response)

  const issues: string[] = []
  const recommendedActions: string[] = []

  // Check for mode violations
  if (routerOutput.mode === 'THINK') {
    // THINK mode should not have execution language
    const executionPatterns = [
      /(?:I will|I'll|going to|will send|will create|will schedule)/i,
      /(?:send|schedule|create|execute|post|submit)/i,
    ]
    
    const hasExecutionLanguage = executionPatterns.some(pattern => pattern.test(responseText))
    if (hasExecutionLanguage) {
      issues.push('THINK mode contains execution language')
      recommendedActions.push('Remove execution language, focus on content generation only')
    }
  } else if (routerOutput.mode === 'PREPARE') {
    // PREPARE mode should not have actual execution steps
    if (typeof response !== 'string' && 'steps' in response) {
      const plan = response as ExecutionPlanCanonical
      // Canonical steps use kind and action.type instead of executionMode and requiredCapabilities
      const hasExecutionSteps = plan.steps.some((step: PlanStepCanonical) => {
        const capabilityId = step.action?.type || ''
        return step.kind === 'external_action' || 
          (capabilityId && (capabilityId.includes('send') || capabilityId.includes('submit')))
      })
      if (hasExecutionSteps) {
        issues.push('PREPARE mode contains execution steps')
        recommendedActions.push('Mark all steps as simulated, remove execution capabilities')
      }
    }
  }

  return {
    passed: issues.length === 0,
    issues,
    recommendedActions,
  }
}

/**
 * Check for over-execution (doing more than asked)
 */
async function checkOverExecution(
  userMessage: string,
  response: string | ExecutionPlanCanonical,
  routerOutput: RouterOutput,
  userId?: string
): Promise<{ passed: boolean; issues: string[]; recommendedActions: string[] }> {
  const responseText = typeof response === 'string' ? response : JSON.stringify(response)

  // Heuristic: check if response is much longer or more complex than needed
  const userComplexity = estimateComplexity(userMessage)
  const responseComplexity = estimateComplexity(responseText)

  const complexityRatio = userComplexity > 0 ? responseComplexity / userComplexity : 1.0

  // Check for unnecessary steps in plans
  let hasUnnecessarySteps = false
  if (typeof response !== 'string' && 'steps' in response) {
    const plan = response as ExecutionPlanCanonical
    // If user asked for something simple but plan has many steps
    if (userComplexity < 0.3 && plan.steps.length > 5) {
      hasUnnecessarySteps = true
    }
  }

  const issues: string[] = []
  const recommendedActions: string[] = []

  if (complexityRatio > 3.0) {
    issues.push('Response is significantly more complex than the request')
    recommendedActions.push('Simplify response to match request complexity')
  }

  if (hasUnnecessarySteps) {
    issues.push('Plan contains unnecessary steps for a simple request')
    recommendedActions.push('Reduce steps to essential actions only')
  }

  return {
    passed: issues.length === 0,
    issues,
    recommendedActions,
  }
}

/**
 * Check if response provides instant value
 */
async function checkInstantValue(
  userMessage: string,
  response: string | ExecutionPlanCanonical,
  routerOutput: RouterOutput,
  userId?: string
): Promise<{ passed: boolean; issues: string[]; recommendedActions: string[] }> {
  const responseText = typeof response === 'string' ? response : JSON.stringify(response)

  const issues: string[] = []
  const recommendedActions: string[] = []

  // Check for empty or very short responses
  if (responseText.length < 20) {
    issues.push('Response is too short to provide value')
    recommendedActions.push('Expand response with useful content')
  }

  // Check for placeholder or generic responses
  const genericPatterns = [
    /(?:I understand|I see|that makes sense|let me help)/i,
    /(?:I can help|I'll assist|I will help)/i,
  ]
  
  const isOnlyGeneric = genericPatterns.every(pattern => pattern.test(responseText)) && responseText.length < 100
  if (isOnlyGeneric) {
    issues.push('Response is too generic and doesn\'t provide specific value')
    recommendedActions.push('Add specific, actionable content')
  }

  // Check if response starts with value (not just acknowledgment)
  const startsWithValue = !responseText.match(/^(?:I understand|I see|That makes sense|Let me)/i)
  if (!startsWithValue && responseText.length < 150) {
    issues.push('Response starts with acknowledgment instead of value')
    recommendedActions.push('Start with the actual answer or content')
  }

  return {
    passed: issues.length === 0,
    issues,
    recommendedActions,
  }
}

/**
 * Generate regeneration prompt based on failed checks
 */
function generateRegenerationPrompt(
  userMessage: string,
  response: string | ExecutionPlanCanonical,
  checks: MetaReasoningCheck,
  routerOutput: RouterOutput
): string {
  const responseText = typeof response === 'string' ? response : JSON.stringify(response)

  const issuesList = checks.issues.join(', ')
  const actionsList = checks.recommendedActions.join(', ')

  return `The previous response failed meta-reasoning checks. Regenerate with these fixes:

Issues: ${issuesList}
Recommended actions: ${actionsList}

User message: "${userMessage}"
Original response: "${responseText.substring(0, 300)}"
Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}

Generate a corrected response that:
- Demonstrates correct understanding
- Uses the correct mode (${routerOutput.mode})
- Avoids over-execution
- Provides instant value`
}

/**
 * Extract keywords from text
 */
function extractKeywords(text: string): string[] {
  // Remove common stop words and extract meaningful words
  const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should', 'could', 'may', 'might', 'can', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they'])
  
  const words = text.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(word => word.length > 3 && !stopWords.has(word))
  
  // Return unique words
  return [...new Set(words)]
}

/**
 * Estimate complexity of text
 */
function estimateComplexity(text: string): number {
  // Simple complexity metric based on length, sentence count, and word variety
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0)
  const words = text.split(/\s+/).filter(w => w.length > 0)
  const uniqueWords = new Set(words.map(w => w.toLowerCase()))
  
  const lengthScore = Math.min(1, text.length / 500)
  const sentenceScore = Math.min(1, sentences.length / 10)
  const varietyScore = Math.min(1, uniqueWords.size / 100)
  
  return (lengthScore + sentenceScore + varietyScore) / 3
}
