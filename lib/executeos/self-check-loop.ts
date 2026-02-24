/**
 * Self-Check Loop
 * 
 * PHASE 4 — SELF-CHECK LOOP
 * 
 * Before returning any response, verify:
 * - task understanding (does response address user's intent?)
 * - mode correctness (is the mode appropriate for the intent?)
 * - relevance (is the response relevant to what was asked?)
 * 
 * If verification fails → silently regenerate response (max 1 regeneration)
 */

import { IntelligenceMode } from './intelligence-modes'
import { RouterOutput } from './router'
import type { ExecutionPlanCanonical } from './types/canonical'
import { getOpenAIClient } from '@/lib/openai'

export interface SelfCheckResult {
  passed: boolean
  issues: SelfCheckIssue[]
  shouldRegenerate: boolean
  reasoning: string
}

export interface SelfCheckIssue {
  type: 'task_understanding' | 'mode_correctness' | 'relevance'
  severity: 'low' | 'medium' | 'high'
  description: string
}

export interface SelfCheckContext {
  userMessage: string
  response: string | ExecutionPlanCanonical
  mode: IntelligenceMode
  routerOutput: RouterOutput
  userId?: string
}

/**
 * Perform self-check before returning response
 */
export async function performSelfCheck(
  context: SelfCheckContext
): Promise<SelfCheckResult> {
  const { userMessage, response, mode, routerOutput } = context

  // Phase 1: Deterministic checks
  const deterministicChecks = performDeterministicSelfCheck(context)
  if (!deterministicChecks.passed) {
    return deterministicChecks
  }

  // Phase 2: LLM-based verification for nuanced cases
  if (typeof response === 'string') {
    return await verifyTextResponse(userMessage, response, mode, routerOutput)
  } else {
    return await verifyPlanResponse(userMessage, response, mode, routerOutput)
  }
}

/**
 * Perform deterministic self-checks
 */
function performDeterministicSelfCheck(
  context: SelfCheckContext
): SelfCheckResult {
  const { userMessage, response, mode, routerOutput } = context
  const issues: SelfCheckIssue[] = []

  // Check 1: Mode correctness - THINK mode should not have execution language
  if (mode === 'THINK' && typeof response === 'string') {
    const executionKeywords = [
      'send email', 'schedule meeting', 'create task', 'execute',
      'I will send', 'I will schedule', 'I will create', 'going to send',
    ]
    const lowerResponse = response.toLowerCase()
    for (const keyword of executionKeywords) {
      if (lowerResponse.includes(keyword)) {
        issues.push({
          type: 'mode_correctness',
          severity: 'high',
          description: `Execution language detected in THINK mode: "${keyword}"`,
        })
      }
    }
  }

  // Check 2: Mode correctness - EXECUTE mode should have action-oriented language
  if (mode === 'EXECUTE' && typeof response === 'string') {
    const thinkKeywords = ['I think', 'maybe', 'perhaps', 'consider', 'suggest']
    const lowerResponse = response.toLowerCase()
    const hasThinkLanguage = thinkKeywords.some(kw => lowerResponse.includes(kw))
    const hasActionLanguage = lowerResponse.includes('will') || lowerResponse.includes('executing')
    
    if (hasThinkLanguage && !hasActionLanguage) {
      issues.push({
        type: 'mode_correctness',
        severity: 'medium',
        description: 'EXECUTE mode response lacks action-oriented language',
      })
    }
  }

  // Check 3: Relevance - response should contain keywords from user message
  if (typeof response === 'string') {
    const userKeywords = extractKeywords(userMessage)
    const responseKeywords = extractKeywords(response)
    const relevanceScore = calculateRelevance(userKeywords, responseKeywords)
    
    if (relevanceScore < 0.2) {
      issues.push({
        type: 'relevance',
        severity: 'high',
        description: `Low relevance score: ${relevanceScore.toFixed(2)}`,
      })
    }
  }

  // Check 4: Task understanding - response should not be too short for complex requests
  if (typeof response === 'string') {
    const complexRequestKeywords = ['analyze', 'compare', 'evaluate', 'research', 'investigate']
    const isComplexRequest = complexRequestKeywords.some(kw => userMessage.toLowerCase().includes(kw))
    
    if (isComplexRequest && response.length < 100) {
      issues.push({
        type: 'task_understanding',
        severity: 'medium',
        description: 'Response too short for complex request',
      })
    }
  }

  // Check 5: Mode correctness - PREPARE mode should have plan structure
  if (mode === 'PREPARE' && typeof response === 'object' && 'steps' in response) {
    const plan = response as ExecutionPlanCanonical
    if (plan.steps.length === 0) {
      issues.push({
        type: 'mode_correctness',
        severity: 'high',
        description: 'PREPARE mode plan has no steps',
      })
    }
  }

  if (issues.length > 0) {
    const highSeverityIssues = issues.filter(i => i.severity === 'high')
    return {
      passed: false,
      issues,
      shouldRegenerate: highSeverityIssues.length > 0,
      reasoning: `Detected ${issues.length} self-check issue(s): ${issues.map(i => i.type).join(', ')}`,
    }
  }

  return {
    passed: true,
    issues: [],
    shouldRegenerate: false,
    reasoning: 'All self-checks passed',
  }
}

/**
 * Verify text response using LLM
 */
async function verifyTextResponse(
  userMessage: string,
  response: string,
  mode: IntelligenceMode,
  routerOutput: RouterOutput
): Promise<SelfCheckResult> {
  const openai = getOpenAIClient()

  const prompt = `Verify this response before returning it to the user. Check:

1. TASK UNDERSTANDING: Does the response fully address the user's intent?
2. MODE CORRECTNESS: Is the mode appropriate? (THINK = no execution, EXECUTE = action-oriented)
3. RELEVANCE: Is the response relevant to what was asked?

User Message: "${userMessage}"
Mode: ${mode}
Domain: ${routerOutput.domain}
Risk Level: ${(routerOutput as any).riskLevel || 'low'}

Response:
${response}

Return JSON:
{
  "passed": true/false,
  "issues": [
    {
      "type": "task_understanding" | "mode_correctness" | "relevance",
      "severity": "low" | "medium" | "high",
      "description": "clear description of issue"
    }
  ],
  "shouldRegenerate": true/false,
  "reasoning": "explanation of verification"
}`

  try {
    const result = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a response verifier. Check task understanding, mode correctness, and relevance. Be strict but fair.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = result.choices[0]?.message?.content
    if (!content) {
      return {
        passed: true,
        issues: [],
        shouldRegenerate: false,
        reasoning: 'Verification failed, defaulting to pass',
      }
    }

    const parsed = JSON.parse(content)
    const issues: SelfCheckIssue[] = Array.isArray(parsed.issues) ? parsed.issues : []
    const shouldRegenerate = parsed.shouldRegenerate === true || issues.some(i => i.severity === 'high')

    return {
      passed: issues.length === 0,
      issues,
      shouldRegenerate,
      reasoning: parsed.reasoning || 'Verification completed',
    }
  } catch (error) {
    console.warn('Self-check verification failed:', error)
    return {
      passed: true,
      issues: [],
      shouldRegenerate: false,
      reasoning: 'Verification failed, defaulting to pass',
    }
  }
}

/**
 * Verify plan response using LLM
 */
async function verifyPlanResponse(
  userMessage: string,
  plan: ExecutionPlanCanonical,
  mode: IntelligenceMode,
  routerOutput: RouterOutput
): Promise<SelfCheckResult> {
  const openai = getOpenAIClient()

  const prompt = `Verify this execution plan before returning it to the user. Check:

1. TASK UNDERSTANDING: Does the plan address the user's intent?
2. MODE CORRECTNESS: Is the mode appropriate? (PREPARE = planning only, EXECUTE = actionable)
3. RELEVANCE: Are the plan steps relevant to what was asked?

User Message: "${userMessage}"
Mode: ${mode}
Domain: ${routerOutput.domain}
Risk Level: ${(routerOutput as any).riskLevel || 'low'}

Plan:
${JSON.stringify(plan, null, 2)}

Return JSON:
{
  "passed": true/false,
  "issues": [
    {
      "type": "task_understanding" | "mode_correctness" | "relevance",
      "severity": "low" | "medium" | "high",
      "description": "clear description of issue"
    }
  ],
  "shouldRegenerate": true/false,
  "reasoning": "explanation of verification"
}`

  try {
    const result = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a plan verifier. Check task understanding, mode correctness, and relevance. Be strict but fair.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = result.choices[0]?.message?.content
    if (!content) {
      return {
        passed: true,
        issues: [],
        shouldRegenerate: false,
        reasoning: 'Verification failed, defaulting to pass',
      }
    }

    const parsed = JSON.parse(content)
    const issues: SelfCheckIssue[] = Array.isArray(parsed.issues) ? parsed.issues : []
    const shouldRegenerate = parsed.shouldRegenerate === true || issues.some(i => i.severity === 'high')

    return {
      passed: issues.length === 0,
      issues,
      shouldRegenerate,
      reasoning: parsed.reasoning || 'Verification completed',
    }
  } catch (error) {
    console.warn('Self-check verification failed:', error)
    return {
      passed: true,
      issues: [],
      shouldRegenerate: false,
      reasoning: 'Verification failed, defaulting to pass',
    }
  }
}

/**
 * Extract keywords from text
 */
function extractKeywords(text: string): string[] {
  const words = text.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 3)
  
  // Remove common stop words
  const stopWords = new Set(['this', 'that', 'with', 'from', 'have', 'will', 'would', 'could', 'should', 'what', 'when', 'where', 'why', 'how'])
  return words.filter(w => !stopWords.has(w))
}

/**
 * Calculate relevance score between user message and response
 */
function calculateRelevance(userKeywords: string[], responseKeywords: string[]): number {
  if (userKeywords.length === 0 || responseKeywords.length === 0) {
    return 0.5
  }

  const userSet = new Set(userKeywords)
  const responseSet = new Set(responseKeywords)
  
  let matches = 0
  for (const keyword of userSet) {
    if (responseSet.has(keyword)) {
      matches++
    }
  }

  return matches / Math.max(userKeywords.length, 1)
}

/**
 * Regenerate response silently (max 1 regeneration)
 */
export async function regenerateResponseSilently(
  userMessage: string,
  originalResponse: string,
  mode: IntelligenceMode,
  routerOutput: RouterOutput,
  issues: SelfCheckIssue[]
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Regenerate this response to fix the issues. Do NOT mention the regeneration process.

User Message: "${userMessage}"
Mode: ${mode}
Domain: ${routerOutput.domain}

Original Response:
${originalResponse}

Issues to fix:
${issues.map(i => `- ${i.type}: ${i.description}`).join('\n')}

Return the regenerated response directly (no JSON, no explanation).`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a response regenerator. Fix issues silently without mentioning the regeneration.',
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
    console.warn('Response regeneration failed:', error)
    return originalResponse
  }
}
