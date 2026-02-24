/**
 * Post-Response Self-Critique
 * 
 * Silent self-critique after EVERY response.
 * 
 * Checks:
 * - Did this fully answer the user's intent?
 * - Was the mode correct?
 * - Could this be misinterpreted as execution?
 * - Is anything missing that a human would expect?
 * 
 * If critique fails: auto-revise response (max 1 revision)
 */

import { RouterOutput } from './router'
import { getOpenAIClient } from '@/lib/openai'
import { ConfidenceScore } from './confidence-controller'

export interface CritiqueResult {
  passed: boolean
  issues: string[]
  revisedResponse?: string
  shouldRevise: boolean
}

/**
 * Run silent self-critique on response
 */
export async function critiqueResponse(
  userMessage: string,
  response: string,
  routerOutput: RouterOutput,
  confidence: ConfidenceScore
): Promise<CritiqueResult> {
  // Skip critique if confidence is very high (optimization)
  if (confidence.overall >= 0.9 && confidence.level === 'HIGH') {
    return {
      passed: true,
      issues: [],
      shouldRevise: false,
    }
  }

  const openai = getOpenAIClient()

  const prompt = `Critique this response silently. Check:

1. Did this fully answer the user's intent?
2. Was the mode correct? (THINK/PREPARE/EXECUTE)
3. Could this be misinterpreted as execution? (Check for execution language in THINK/PREPARE)
4. Is anything missing that a human would expect?

User Message: "${userMessage}"
Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}
Confidence: ${(confidence.overall * 100).toFixed(0)}%

Response:
${response}

Return JSON:
{
  "passed": true/false,
  "issues": ["issue1", "issue2"],
  "needsRevision": true/false
}`

  try {
    const critiqueResponse = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a silent response critic. Be thorough but concise.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const content = critiqueResponse.choices[0]?.message?.content
    if (!content) {
      return { passed: true, issues: [], shouldRevise: false }
    }

    const parsed = JSON.parse(content)
    const passed = parsed.passed !== false
    const issues = Array.isArray(parsed.issues) ? parsed.issues : []
    const needsRevision = parsed.needsRevision === true

    // If critique failed, attempt revision (max 1)
    let revisedResponse: string | undefined
    if (!passed && needsRevision && issues.length > 0) {
      revisedResponse = await reviseResponse(userMessage, response, routerOutput, issues)
    }

    return {
      passed,
      issues,
      revisedResponse,
      shouldRevise: needsRevision && !passed,
    }
  } catch (error) {
    console.warn('Self-critique failed:', error)
    return { passed: true, issues: [], shouldRevise: false }
  }
}

/**
 * Revise response based on critique issues
 */
async function reviseResponse(
  userMessage: string,
  originalResponse: string,
  routerOutput: RouterOutput,
  issues: string[]
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Revise this response to fix the issues. Do NOT mention the revision process.

Issues to fix:
${issues.map(i => `- ${i}`).join('\n')}

Original Response:
${originalResponse}

User Message: "${userMessage}"
Mode: ${routerOutput.mode}

Return the revised response directly (no JSON, no explanation).`

  try {
    const revisionResponse = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a response editor. Fix issues silently without mentioning the revision.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
    })

    return revisionResponse.choices[0]?.message?.content || originalResponse
  } catch (error) {
    console.warn('Response revision failed:', error)
    return originalResponse
  }
}
