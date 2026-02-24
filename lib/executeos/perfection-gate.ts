/**
 * Perfection Gate
 * 
 * Final output check before sending any response.
 * 
 * Verifies:
 * - no execution language in THINK/PREPARE
 * - matches inferred domain
 * - matches user's historical preferences
 * - meets completeness threshold
 * - tone matches task type
 * 
 * If any fail: revise once, else fallback to clarification
 */

import { RouterOutput } from './router'
import { UserCalibration } from './user-calibration'
import { ConfidenceScore } from './confidence-controller'

export interface PerfectionCheck {
  passed: boolean
  issues: string[]
  revisedResponse?: string
  shouldClarify: boolean
}

/**
 * Run perfection gate check
 */
export async function checkPerfection(
  response: string,
  routerOutput: RouterOutput,
  calibration: UserCalibration,
  confidence: ConfidenceScore,
  userMessage: string
): Promise<PerfectionCheck> {
  const issues: string[] = []

  // Check 1: No execution language in THINK/PREPARE
  if (routerOutput.mode === 'THINK' || routerOutput.mode === 'PREPARE') {
    const executionKeywords = [
      'I will send', 'I\'ll send', 'will send', 'going to send',
      'I will schedule', 'I\'ll schedule', 'will schedule',
      'I will create', 'I\'ll create', 'will create',
      'I will execute', 'I\'ll execute', 'will execute',
      'sending', 'scheduling', 'booking', 'creating event',
      'email will be sent', 'message will be sent',
    ]

    const lowerResponse = response.toLowerCase()
    for (const keyword of executionKeywords) {
      if (lowerResponse.includes(keyword.toLowerCase())) {
        issues.push(`Execution language detected: "${keyword}"`)
      }
    }
  }

  // Check 2: Matches inferred domain (heuristic)
  const domainKeywords: Record<string, string[]> = {
    sales: ['sales', 'pitch', 'script', 'outreach', 'client'],
    admin: ['meeting', 'schedule', 'calendar', 'agenda', 'coordinate'],
    content: ['content', 'post', 'social', 'blog', 'article'],
  }

  const domainKeywordsForDomain = domainKeywords[routerOutput.domain] || []
  const lowerResponse = response.toLowerCase()
  const hasDomainKeywords = domainKeywordsForDomain.some(kw => lowerResponse.includes(kw))

  if (domainKeywordsForDomain.length > 0 && !hasDomainKeywords && response.length > 100) {
    issues.push(`Response may not match domain: ${routerOutput.domain}`)
  }

  // Check 3: Matches user's historical preferences (verbosity)
  const expectedLength = calibration.preferredVerbosity === 'concise' ? 100 : 
                         calibration.preferredVerbosity === 'detailed' ? 500 : 250

  if (response.length < expectedLength * 0.5 && routerOutput.mode === 'THINK') {
    issues.push(`Response too short for user preference: ${calibration.preferredVerbosity}`)
  }

  // Check 4: Meets completeness threshold
  if (confidence.completeness < 0.7) {
    issues.push(`Completeness below threshold: ${(confidence.completeness * 100).toFixed(0)}%`)
  }

  // Check 5: Tone matches task type (heuristic)
  const taskType = routerOutput.domain
  const hasProfessionalTone = lowerResponse.includes('professional') || 
                            lowerResponse.includes('business') ||
                            lowerResponse.includes('client')

  if (taskType === 'sales' && !hasProfessionalTone && response.length > 200) {
    issues.push('Tone may not match sales domain')
  }

  // If issues found, attempt revision
  if (issues.length > 0) {
    const revisedResponse = await reviseForPerfection(
      response,
      userMessage,
      routerOutput,
      issues
    )

    // Re-check revised response
    const recheck = await checkPerfection(
      revisedResponse,
      routerOutput,
      calibration,
      confidence,
      userMessage
    )

    if (recheck.issues.length === 0) {
      return {
        passed: true,
        issues: [],
        revisedResponse,
        shouldClarify: false,
      }
    }

    // If revision still has issues, fallback to clarification
    return {
      passed: false,
      issues: recheck.issues,
      shouldClarify: true,
    }
  }

  return {
    passed: true,
    issues: [],
    shouldClarify: false,
  }
}

/**
 * Revise response for perfection
 */
async function reviseForPerfection(
  response: string,
  userMessage: string,
  routerOutput: RouterOutput,
  issues: string[]
): Promise<string> {
  const { getOpenAIClient } = await import('@/lib/openai')
  const openai = getOpenAIClient()

  const prompt = `Revise this response to fix perfection issues. Do NOT mention the revision.

Issues to fix:
${issues.map(i => `- ${i}`).join('\n')}

Original Response:
${response}

User Message: "${userMessage}"
Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}

Rules:
- THINK/PREPARE mode: NO execution language
- Match domain tone
- Be complete and helpful

Return the revised response directly (no JSON, no explanation).`

  try {
    const revisionResponse = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a perfection editor. Fix issues silently.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
    })

    return revisionResponse.choices[0]?.message?.content || response
  } catch (error) {
    console.warn('Perfection revision failed:', error)
    return response
  }
}
