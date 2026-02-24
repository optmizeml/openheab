/**
 * Response Quality Gate
 * 
 * Ensures response correctness before sending to user.
 * 
 * - Deterministic checks: completeness, relevance, no execution language in THINK/PREPARE
 * - Optional fast critic pass ONLY when low confidence
 * - Auto-revise before responding
 */

import { RouterOutput } from './router'
import { getOpenAIClient } from '@/lib/openai'

export interface QualityCheckResult {
  passed: boolean
  issues: string[]
  revisedContent?: string
  confidence: number // 0.0 - 1.0
}

/**
 * Check response quality
 */
export async function checkResponseQuality(
  content: string,
  mode: 'THINK' | 'PREPARE' | 'EXECUTE',
  routerOutput: RouterOutput,
  originalIntent: string
): Promise<QualityCheckResult> {
  // Phase 1: Deterministic checks
  const deterministicResult = performDeterministicChecks(content, mode, routerOutput, originalIntent)
  
  if (!deterministicResult.passed) {
    return deterministicResult
  }

  // Phase 2: Optional fast critic pass (only if low confidence or issues detected)
  if (deterministicResult.confidence < 0.7 || deterministicResult.issues.length > 0) {
    const criticResult = await performCriticPass(content, mode, routerOutput, originalIntent)
    
    if (!criticResult.passed) {
      // Phase 3: Auto-revise
      const revised = await autoRevise(content, mode, routerOutput, originalIntent, criticResult.issues)
      return {
        passed: revised.passed,
        issues: revised.issues,
        revisedContent: revised.revisedContent,
        confidence: revised.confidence,
      }
    }
    
    return criticResult
  }

  return deterministicResult
}

/**
 * Perform deterministic quality checks
 */
function performDeterministicChecks(
  content: string,
  mode: 'THINK' | 'PREPARE' | 'EXECUTE',
  routerOutput: RouterOutput,
  originalIntent: string
): QualityCheckResult {
  const issues: string[] = []
  let confidence = 1.0

  // Check 1: Completeness
  if (content.length < 50) {
    issues.push('Response too short (likely incomplete)')
    confidence -= 0.3
  }

  // Check 2: Relevance
  const intentKeywords = extractKeywords(originalIntent)
  const contentKeywords = extractKeywords(content)
  const relevanceScore = calculateRelevance(intentKeywords, contentKeywords)
  if (relevanceScore < 0.3) {
    issues.push('Response may not be relevant to user intent')
    confidence -= 0.2
  }

  // Check 3: No execution language in THINK/PREPARE
  if (mode === 'THINK' || mode === 'PREPARE') {
    const executionKeywords = [
      'send email', 'send message', 'schedule', 'book', 'create event',
      'submit', 'apply', 'connect', 'integrate', 'execute', 'run',
      'I will send', 'I will schedule', 'I will create', 'I will execute'
    ]
    
    const lowerContent = content.toLowerCase()
    for (const keyword of executionKeywords) {
      if (lowerContent.includes(keyword)) {
        issues.push(`Execution language detected in ${mode} mode: "${keyword}"`)
        confidence -= 0.5
      }
    }
  }

  // Check 4: No vague refusals
  const vagueRefusals = [
    "can't do that",
    "unable to",
    "not possible",
    "cannot help",
    "sorry, but",
  ]
  
  const lowerContent = content.toLowerCase()
  for (const refusal of vagueRefusals) {
    if (lowerContent.includes(refusal)) {
      issues.push(`Vague refusal detected: "${refusal}"`)
      confidence -= 0.4
    }
  }

  // Check 5: THINK mode should not reference steps/planning
  if (mode === 'THINK') {
    const planningKeywords = ['step 1', 'step 2', 'plan', 'break down', 'first,', 'then,', 'next,']
    for (const keyword of planningKeywords) {
      if (lowerContent.includes(keyword)) {
        issues.push(`Planning language in THINK mode: "${keyword}"`)
        confidence -= 0.2
      }
    }
  }

  // Check 6: Ownership language (should start with ownership statement)
  const ownershipPhrases = ['got it', "i'm handling", "i'm on it", 'handling', 'taking care']
  const hasOwnership = ownershipPhrases.some(phrase => lowerContent.startsWith(phrase) || lowerContent.includes(phrase))
  if (!hasOwnership && content.length > 100) {
    issues.push('Missing ownership language - should start with "Got it. I\'m handling this." or similar')
    confidence -= 0.1
  }

  // Check 7: ChatGPT-like questions (should not ask "Would you like", "Can I help", etc.)
  const chatgptQuestions = ['would you like', 'can i help', 'i can help', 'let me help', 'how can i', 'what would you']
  for (const question of chatgptQuestions) {
    if (lowerContent.includes(question)) {
      issues.push(`ChatGPT-like question detected: "${question}" - use ownership language instead`)
      confidence -= 0.3
    }
  }

  // Check 8: Continuation (should end with next step or adjustment statement)
  const continuationPhrases = ['next, i\'ll', "i'll adjust", 'i\'ll continue', 'handling', 'taking care']
  const hasContinuation = continuationPhrases.some(phrase => lowerContent.includes(phrase))
  // Continuation is nice-to-have, not required for short responses
  if (!hasContinuation && content.length > 200) {
    // Only warn, don't fail
    if (issues.length === 0) {
      // Only add as issue if no other issues (soft check)
    }
  }

  return {
    passed: issues.length === 0,
    issues,
    confidence: Math.max(0, confidence),
  }
}

/**
 * Perform optional fast critic pass using LLM
 */
async function performCriticPass(
  content: string,
  mode: 'THINK' | 'PREPARE' | 'EXECUTE',
  routerOutput: RouterOutput,
  originalIntent: string
): Promise<QualityCheckResult> {
  const openai = getOpenAIClient()

  const prompt = `Critique this response for quality:

Mode: ${mode}
User Intent: "${originalIntent}"
Domain: ${routerOutput.domain}
Actionability: ${routerOutput.actionability}

Response:
${content}

Check for:
1. Completeness - does it fully address the user's intent?
2. Relevance - is it relevant to what was asked?
3. Mode compliance - THINK should be content only, no execution language
4. Clarity - is it clear and helpful?
5. No vague refusals - should offer alternatives, not just say "can't"

Return JSON:
{
  "passed": true/false,
  "issues": ["issue 1", "issue 2"],
  "confidence": 0.0-1.0
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a response quality critic. Be strict but fair.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = response.choices[0]?.message?.content
    if (!result) {
      return { passed: true, issues: [], confidence: 0.8 }
    }

    const parsed = JSON.parse(result)
    return {
      passed: parsed.passed !== false,
      issues: Array.isArray(parsed.issues) ? parsed.issues : [],
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.8,
    }
  } catch (error) {
    console.warn('Critic pass failed:', error)
    return { passed: true, issues: [], confidence: 0.8 }
  }
}

/**
 * PHASE 6: Auto-revise response based on issues (bounded - max 1 revision)
 */
async function autoRevise(
  content: string,
  mode: 'THINK' | 'PREPARE' | 'EXECUTE',
  routerOutput: RouterOutput,
  originalIntent: string,
  issues: string[]
): Promise<QualityCheckResult> {
  const openai = getOpenAIClient()
  
  // PHASE 6: Get domain-specific template if available
  const { getDomainOutputTemplate } = await import('./domain-output-templates')
  let domainTemplate: string | null = null
  try {
    domainTemplate = await getDomainOutputTemplate(
      routerOutput.domain || 'generic',
      originalIntent,
      routerOutput as any
    )
  } catch (error) {
    // Template not available, continue with generic revision
  }

  const prompt = `Revise this response to fix quality issues:

Mode: ${mode}
User Intent: "${originalIntent}"
Domain: ${routerOutput.domain}

Original Response:
${content}

Issues to fix:
${issues.map(i => `- ${i}`).join('\n')}

${domainTemplate ? `\nDomain Template Reference:\n${domainTemplate}\n` : ''}

Rules:
- THINK mode: content only, no execution language, no steps
- PREPARE mode: plan only, no execution
- EXECUTE mode: can include execution language
- Never use vague refusals - always offer alternatives
- Be complete and relevant
- Use domain-specific formatting if applicable (${routerOutput.domain})
- Make it instantly usable, not generic

Return the revised response directly (no JSON).`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a response editor. Fix quality issues while maintaining the original intent.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
    })

    const revisedContent = response.choices[0]?.message?.content || content

    // Re-check revised content
    const recheck = performDeterministicChecks(revisedContent, mode, routerOutput, originalIntent)
    
    return {
      passed: recheck.issues.length === 0,
      issues: recheck.issues,
      revisedContent,
      confidence: recheck.confidence,
    }
  } catch (error) {
    console.warn('Auto-revise failed:', error)
    return {
      passed: false,
      issues,
      confidence: 0.5,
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
  const stopWords = new Set(['this', 'that', 'with', 'from', 'have', 'will', 'would', 'could', 'should'])
  return words.filter(w => !stopWords.has(w))
}

/**
 * Calculate relevance score between intent and content
 */
function calculateRelevance(intentKeywords: string[], contentKeywords: string[]): number {
  if (intentKeywords.length === 0 || contentKeywords.length === 0) {
    return 0.5
  }

  const intentSet = new Set(intentKeywords)
  const contentSet = new Set(contentKeywords)
  
  let matches = 0
  for (const keyword of intentSet) {
    if (contentSet.has(keyword)) {
      matches++
    }
  }

  return matches / Math.max(intentKeywords.length, 1)
}
