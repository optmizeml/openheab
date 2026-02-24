/**
 * Human Judgment Engine
 * 
 * PHASE 1 — HUMAN JUDGMENT ENGINE
 * 
 * Evaluates plans and responses for:
 * - appropriateness (right approach for user's intent?)
 * - proportionality (overkill or too simple?)
 * - reputational risk (could embarrass user or damage reputation?)
 * - overengineering (unnecessarily complex?)
 * - user sophistication (too technical or too simple?)
 * 
 * Can:
 * - downgrade EXECUTE → PREPARE → THINK
 * - simplify plans
 * - rewrite outputs
 */

import { IntelligenceMode } from './intelligence-modes'
import { RouterOutput } from './router'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'
import { getOpenAIClient } from '@/lib/openai'
import { getUserModel, deriveAdaptiveBehavior, type AdaptiveBehavior } from './user-model'

export interface JudgmentResult {
  passed: boolean
  issues: JudgmentIssue[]
  recommendedMode?: IntelligenceMode
  simplifiedPlan?: ExecutionPlanCanonical
  rewrittenContent?: string
  reasoning: string
}

export interface JudgmentIssue {
  type: 'appropriateness' | 'proportionality' | 'reputational_risk' | 'overengineering' | 'user_sophistication'
  severity: 'low' | 'medium' | 'high'
  description: string
  recommendation: string
}

export interface JudgmentContext {
  userMessage: string
  currentMode: IntelligenceMode
  routerOutput: RouterOutput
  plan?: ExecutionPlanCanonical
  response?: string
  userId?: string
  adaptiveBehavior?: AdaptiveBehavior // PHASE 2: Include adaptive behavior
}

/**
 * Evaluate plan or response using human judgment
 */
export async function evaluateJudgment(
  context: JudgmentContext
): Promise<JudgmentResult> {
  const { userMessage, currentMode, routerOutput, plan, response, userId } = context

  // PHASE 2: Get adaptive behavior if userId provided
  let adaptiveBehavior = context.adaptiveBehavior
  if (!adaptiveBehavior && userId) {
    try {
      const userModel = await getUserModel(userId)
      adaptiveBehavior = deriveAdaptiveBehavior(userModel, {
        mode: currentMode,
        domain: routerOutput.domain,
        riskLevel: (routerOutput as any).riskLevel || 'low',
      })
    } catch (error) {
      console.warn('Failed to get adaptive behavior for judgment:', error)
    }
  }

  // Phase 1: Deterministic checks for obvious issues
  const deterministicChecks = performDeterministicJudgment(context)
  if (!deterministicChecks.passed) {
    // PHASE 2: Adjust judgment based on user risk tolerance
    if (adaptiveBehavior && adaptiveBehavior.executionAggressiveness === 'aggressive') {
      // More lenient judgment for high risk tolerance users
      if (deterministicChecks.issues.some(i => i.type === 'reputational_risk' && i.severity === 'medium')) {
        // Downgrade medium risk issues for aggressive users
        deterministicChecks.issues = deterministicChecks.issues.map(issue => 
          issue.type === 'reputational_risk' && issue.severity === 'medium'
            ? { ...issue, severity: 'low' as const }
            : issue
        )
      }
    }
    return deterministicChecks
  }

  // Phase 2: LLM-based judgment for nuanced evaluation
  if (plan) {
    return await evaluatePlanJudgment({ ...context, adaptiveBehavior }, plan)
  } else if (response) {
    return await evaluateResponseJudgment({ ...context, adaptiveBehavior }, response)
  }

  // Fallback: no issues detected
  return {
    passed: true,
    issues: [],
    reasoning: 'No judgment issues detected',
  }
}

/**
 * Perform deterministic judgment checks
 */
function performDeterministicJudgment(
  context: JudgmentContext
): JudgmentResult {
  const { userMessage, currentMode, plan, response } = context
  const issues: JudgmentIssue[] = []

  // Check 1: Overengineering - too many steps for simple tasks
  if (plan && plan.steps.length > 15) {
    const simpleTaskKeywords = ['send email', 'schedule meeting', 'create task', 'send message']
    const isSimpleTask = simpleTaskKeywords.some(kw => userMessage.toLowerCase().includes(kw))
    
    if (isSimpleTask) {
      issues.push({
        type: 'overengineering',
        severity: 'medium',
        description: `Plan has ${plan.steps.length} steps for a simple task`,
        recommendation: 'Simplify plan to 3-5 essential steps',
      })
    }
  }

  // Check 2: Reputational risk - high-risk actions without safeguards
  if (plan && currentMode === 'EXECUTE') {
    // Canonical steps use risk and kind instead of riskLevel and executionMode
    const highRiskSteps = plan.steps.filter((step: PlanStepCanonical) => 
      step.risk === 'high' && 
      step.kind === 'external_action' &&
      !step.requiresApproval
    )
    
    if (highRiskSteps.length > 0) {
      issues.push({
        type: 'reputational_risk',
        severity: 'high',
        description: `${highRiskSteps.length} high-risk steps without approval gates`,
        recommendation: 'Add approval gates or downgrade to PREPARE mode',
      })
    }
  }

  // Check 3: Appropriateness - EXECUTE mode for non-execution intent
  if (currentMode === 'EXECUTE') {
    const thinkKeywords = ['write', 'draft', 'explain', 'describe', 'brainstorm', 'think']
    const hasThinkIntent = thinkKeywords.some(kw => userMessage.toLowerCase().includes(kw))
    
    if (hasThinkIntent && !userMessage.toLowerCase().includes('send') && !userMessage.toLowerCase().includes('execute')) {
      issues.push({
        type: 'appropriateness',
        severity: 'high',
        description: 'EXECUTE mode selected for content generation intent',
        recommendation: 'Downgrade to THINK mode',
      })
    }
  }

  // Check 4: User sophistication - overly technical language
  if (response) {
    const technicalTerms = ['API', 'endpoint', 'webhook', 'JSON', 'REST', 'OAuth', 'JWT', 'database schema']
    const technicalCount = technicalTerms.filter(term => 
      response.toLowerCase().includes(term.toLowerCase())
    ).length
    
    if (technicalCount > 3) {
      issues.push({
        type: 'user_sophistication',
        severity: 'low',
        description: 'Response contains excessive technical jargon',
        recommendation: 'Simplify language for better accessibility',
      })
    }
  }

  // Check 5: Proportionality - complex plan for simple request
  if (plan && plan.steps.length > 10) {
    const simpleRequestPatterns = [
      /^send (an? )?email/i,
      /^schedule (a )?meeting/i,
      /^create (a )?task/i,
      /^write (a )?(short )?(email|message)/i,
    ]
    
    const isSimpleRequest = simpleRequestPatterns.some(pattern => pattern.test(userMessage))
    
    if (isSimpleRequest) {
      issues.push({
        type: 'proportionality',
        severity: 'medium',
        description: 'Complex plan generated for simple request',
        recommendation: 'Simplify to match request complexity',
      })
    }
  }

  if (issues.length > 0) {
    const highSeverityIssues = issues.filter(i => i.severity === 'high')
    const recommendedMode = highSeverityIssues.some(i => i.type === 'appropriateness' && i.recommendation.includes('THINK'))
      ? 'THINK'
      : highSeverityIssues.some(i => i.type === 'reputational_risk' && i.recommendation.includes('PREPARE'))
      ? 'PREPARE'
      : undefined

    return {
      passed: false,
      issues,
      recommendedMode,
      reasoning: `Detected ${issues.length} judgment issue(s): ${issues.map(i => i.type).join(', ')}`,
    }
  }

  return {
    passed: true,
    issues: [],
    reasoning: 'No deterministic judgment issues detected',
  }
}

/**
 * Evaluate plan using LLM-based judgment
 */
async function evaluatePlanJudgment(
  context: JudgmentContext,
  plan: ExecutionPlanCanonical
): Promise<JudgmentResult> {
  const { userMessage, currentMode, routerOutput } = context
  const openai = getOpenAIClient()

  const prompt = `Evaluate this execution plan using human judgment. Consider:

1. APPROPRIATENESS: Is this the right approach for the user's intent?
2. PROPORTIONALITY: Is this overkill or too simple for the request?
3. REPUTATIONAL RISK: Could this embarrass the user or damage their reputation?
4. OVERENGINEERING: Is this unnecessarily complex?
5. USER SOPHISTICATION: Is this too technical or too simple for the user?

User Message: "${userMessage}"
Current Mode: ${currentMode}
Domain: ${routerOutput.domain}
Risk Level: ${(routerOutput as any).riskLevel || 'low'}
Confidence: ${((typeof routerOutput.confidence === 'object' ? routerOutput.confidence.mode : routerOutput.confidence) * 100).toFixed(0)}%

Plan:
${JSON.stringify(plan, null, 2)}

Return JSON:
{
  "passed": true/false,
  "issues": [
    {
      "type": "appropriateness" | "proportionality" | "reputational_risk" | "overengineering" | "user_sophistication",
      "severity": "low" | "medium" | "high",
      "description": "clear description of issue",
      "recommendation": "specific recommendation"
    }
  ],
  "recommendedMode": "THINK" | "PREPARE" | "EXECUTE" | null,
  "shouldSimplify": true/false,
  "reasoning": "explanation of judgment"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a human judgment engine. Evaluate plans for appropriateness, proportionality, reputational risk, overengineering, and user sophistication.

CRITICAL RULES:
- If plan is inappropriate for user intent → recommend mode downgrade
- If plan is overengineered → recommend simplification
- If plan has reputational risk → recommend PREPARE mode or add safeguards
- If plan is too complex for simple request → recommend simplification
- If plan uses too much technical jargon → recommend simplification

Be strict but fair. Prioritize user safety and appropriateness.`,
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return {
        passed: true,
        issues: [],
        reasoning: 'Judgment evaluation failed, defaulting to pass',
      }
    }

    const parsed = JSON.parse(content)
    const issues: JudgmentIssue[] = Array.isArray(parsed.issues) ? parsed.issues : []
    const recommendedMode = parsed.recommendedMode || undefined
    const shouldSimplify = parsed.shouldSimplify === true

    // Generate simplified plan if needed
    let simplifiedPlan: ExecutionPlanCanonical | undefined
    if (shouldSimplify && issues.some(i => i.type === 'overengineering' || i.type === 'proportionality')) {
      simplifiedPlan = await simplifyPlan(plan, userMessage, issues)
    }

    return {
      passed: issues.length === 0,
      issues,
      recommendedMode: recommendedMode as IntelligenceMode | undefined,
      simplifiedPlan,
      reasoning: parsed.reasoning || 'Judgment evaluation completed',
    }
  } catch (error) {
    console.warn('Plan judgment evaluation failed:', error)
    return {
      passed: true,
      issues: [],
      reasoning: 'Judgment evaluation failed, defaulting to pass',
    }
  }
}

/**
 * Evaluate response using LLM-based judgment
 */
async function evaluateResponseJudgment(
  context: JudgmentContext,
  response: string
): Promise<JudgmentResult> {
  const { userMessage, currentMode, routerOutput } = context
  const openai = getOpenAIClient()

  const prompt = `Evaluate this response using human judgment. Consider:

1. APPROPRIATENESS: Is this the right response for the user's intent?
2. PROPORTIONALITY: Is this overkill or too simple?
3. REPUTATIONAL RISK: Could this embarrass the user?
4. OVERENGINEERING: Is this unnecessarily complex?
5. USER SOPHISTICATION: Is this too technical or too simple?

User Message: "${userMessage}"
Current Mode: ${currentMode}
Domain: ${routerOutput.domain}

Response:
${response}

Return JSON:
{
  "passed": true/false,
  "issues": [
    {
      "type": "appropriateness" | "proportionality" | "reputational_risk" | "overengineering" | "user_sophistication",
      "severity": "low" | "medium" | "high",
      "description": "clear description of issue",
      "recommendation": "specific recommendation"
    }
  ],
  "recommendedMode": "THINK" | "PREPARE" | "EXECUTE" | null,
  "shouldRewrite": true/false,
  "reasoning": "explanation of judgment"
}`

  try {
    const response_result = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a human judgment engine. Evaluate responses for appropriateness, proportionality, reputational risk, overengineering, and user sophistication.

CRITICAL RULES:
- If response is inappropriate → recommend mode downgrade
- If response is overengineered → recommend rewriting
- If response has reputational risk → recommend rewriting
- If response is too technical → recommend simplification
- If response is too simple for sophisticated user → recommend enhancement

Be strict but fair. Prioritize user safety and appropriateness.`,
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response_result.choices[0]?.message?.content
    if (!content) {
      return {
        passed: true,
        issues: [],
        reasoning: 'Judgment evaluation failed, defaulting to pass',
      }
    }

    const parsed = JSON.parse(content)
    const issues: JudgmentIssue[] = Array.isArray(parsed.issues) ? parsed.issues : []
    const recommendedMode = parsed.recommendedMode || undefined
    const shouldRewrite = parsed.shouldRewrite === true

    // Rewrite response if needed
    let rewrittenContent: string | undefined
    if (shouldRewrite && issues.length > 0) {
      rewrittenContent = await rewriteResponse(response, userMessage, currentMode, routerOutput, issues)
    }

    return {
      passed: issues.length === 0,
      issues,
      recommendedMode: recommendedMode as IntelligenceMode | undefined,
      rewrittenContent,
      reasoning: parsed.reasoning || 'Judgment evaluation completed',
    }
  } catch (error) {
    console.warn('Response judgment evaluation failed:', error)
    return {
      passed: true,
      issues: [],
      reasoning: 'Judgment evaluation failed, defaulting to pass',
    }
  }
}

/**
 * Simplify an overengineered plan
 */
async function simplifyPlan(
  plan: ExecutionPlanCanonical,
  userMessage: string,
  issues: JudgmentIssue[]
): Promise<ExecutionPlanCanonical> {
  const openai = getOpenAIClient()

  const prompt = `Simplify this overengineered plan. Keep only essential steps.

User Message: "${userMessage}"

Original Plan:
${JSON.stringify(plan, null, 2)}

Issues:
${issues.map(i => `- ${i.type}: ${i.description}`).join('\n')}

Return simplified plan as JSON with same structure, but with fewer, more essential steps.
Maximum 5-7 steps for simple requests, 10 steps for complex requests.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a plan simplifier. Remove unnecessary complexity while maintaining effectiveness.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = response.choices[0]?.message?.content
    if (!content) {
      return plan // Return original if simplification fails
    }

    const simplified = JSON.parse(content)
    return simplified as ExecutionPlanCanonical
  } catch (error) {
    console.warn('Plan simplification failed:', error)
    return plan // Return original if simplification fails
  }
}

/**
 * Rewrite a response to fix judgment issues
 */
async function rewriteResponse(
  originalResponse: string,
  userMessage: string,
  currentMode: IntelligenceMode,
  routerOutput: RouterOutput,
  issues: JudgmentIssue[]
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Rewrite this response to fix judgment issues. Do NOT mention the revision process.

User Message: "${userMessage}"
Mode: ${currentMode}
Domain: ${routerOutput.domain}

Original Response:
${originalResponse}

Issues to fix:
${issues.map(i => `- ${i.type}: ${i.description} → ${i.recommendation}`).join('\n')}

Return the rewritten response directly (no JSON, no explanation).`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a response editor. Fix judgment issues silently without mentioning the revision.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
    })

    return response.choices[0]?.message?.content || originalResponse
  } catch (error) {
    console.warn('Response rewrite failed:', error)
    return originalResponse
  }
}
