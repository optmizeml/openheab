/**
 * Natural Language Conversion
 * 
 * PHASE 8 — FINAL POLISH
 * 
 * Ensures natural language everywhere:
 * - No system jargon
 * - Human-friendly phrasing
 * - Conversational tone
 * - Clear, simple explanations
 */

import { getOpenAIClient } from '@/lib/openai'

/**
 * Convert system language to natural language
 */
export async function convertToNaturalLanguage(
  text: string,
  context?: {
    mode?: string
    domain?: string
    userVerbosity?: 'low' | 'medium' | 'high'
  }
): Promise<string> {
  // Phase 1: Quick deterministic replacements
  let natural = performDeterministicNaturalization(text)

  // Phase 2: LLM-based conversion for complex cases
  if (containsJargon(natural) || containsSystemLanguage(natural)) {
    natural = await performLLMNaturalization(natural, context)
  }

  return natural
}

/**
 * Perform deterministic natural language replacements
 */
function performDeterministicNaturalization(text: string): string {
  let natural = text

  // Replace system jargon with natural language
  const replacements: Array<[RegExp, string]> = [
    // Execution language
    [/execution mode/gi, 'way to do this'],
    [/execution plan/gi, 'plan'],
    [/execution step/gi, 'step'],
    [/capability resolution/gi, 'how to do this'],
    [/capability class/gi, 'method'],
    
    // Technical terms
    [/API endpoint/gi, 'connection'],
    [/webhook/gi, 'notification'],
    [/JSON payload/gi, 'data'],
    [/OAuth/gi, 'authentication'],
    [/JWT token/gi, 'authentication'],
    [/database schema/gi, 'data structure'],
    [/RLS policy/gi, 'security rule'],
    
    // System states
    [/status: pending/gi, 'waiting'],
    [/status: completed/gi, 'done'],
    [/status: failed/gi, 'couldn\'t complete'],
    [/status: paused/gi, 'paused'],
    
    // Mode language
    [/THINK mode/gi, 'thinking mode'],
    [/EXECUTE mode/gi, 'execution mode'],
    [/PREPARE mode/gi, 'planning mode'],
    [/EXPLORE mode/gi, 'research mode'],
    
    // Error language
    [/error occurred/gi, 'something went wrong'],
    [/exception thrown/gi, 'something went wrong'],
    [/failed to execute/gi, 'couldn\'t do'],
    [/execution failed/gi, 'couldn\'t complete'],
    
    // Action language
    [/execute action/gi, 'do this'],
    [/perform action/gi, 'do this'],
    [/trigger action/gi, 'start this'],
    
    // Approval language
    [/requires approval/gi, 'needs your okay'],
    [/approval required/gi, 'needs your okay'],
    [/awaiting approval/gi, 'waiting for your okay'],
    
    // Proof language
    [/proof bundle/gi, 'receipt'],
    [/execution receipt/gi, 'receipt'],
    [/verification proof/gi, 'proof'],
  ]

  for (const [pattern, replacement] of replacements) {
    natural = natural.replace(pattern, replacement)
  }

  return natural
}

/**
 * Check if text contains jargon
 */
function containsJargon(text: string): boolean {
  const jargonTerms = [
    'API', 'endpoint', 'webhook', 'JSON', 'OAuth', 'JWT', 'schema',
    'RLS', 'capability', 'execution mode', 'router output', 'intent classification',
  ]

  const lowerText = text.toLowerCase()
  return jargonTerms.some(term => lowerText.includes(term.toLowerCase()))
}

/**
 * Check if text contains system language
 */
function containsSystemLanguage(text: string): boolean {
  const systemTerms = [
    'execution plan', 'capability resolution', 'router output',
    'intent classification', 'mode selection', 'domain classification',
  ]

  const lowerText = text.toLowerCase()
  return systemTerms.some(term => lowerText.includes(term.toLowerCase()))
}

/**
 * Perform LLM-based naturalization
 */
async function performLLMNaturalization(
  text: string,
  context?: {
    mode?: string
    domain?: string
    userVerbosity?: 'low' | 'medium' | 'high'
  }
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Convert this system language to natural, conversational language. Remove all jargon and technical terms.

Original Text:
${text}

${context?.mode ? `Mode: ${context.mode}` : ''}
${context?.domain ? `Domain: ${context.domain}` : ''}
${context?.userVerbosity ? `User prefers: ${context.userVerbosity} detail` : ''}

Rules:
- Use simple, everyday words
- Be conversational and friendly
- Remove all technical jargon (API, endpoint, webhook, JSON, OAuth, JWT, schema, RLS, capability, execution mode, router output, etc.)
- Explain things clearly without assuming technical knowledge
- Keep it concise if user prefers low verbosity
- Be natural, like talking to a friend

Return the natural language version directly (no JSON, no explanation).`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a natural language converter. Convert technical/system language to friendly, conversational language.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
    })

    return response.choices[0]?.message?.content || text
  } catch (error) {
    console.warn('LLM naturalization failed:', error)
    return text
  }
}

/**
 * Ensure instant value on first response
 */
export function ensureInstantValue(
  response: string,
  userMessage: string
): string {
  // Check if response provides immediate value
  const providesValue = checkProvidesValue(response, userMessage)

  if (!providesValue) {
    // Add immediate value
    return addImmediateValue(response, userMessage)
  }

  return response
}

/**
 * Check if response provides immediate value
 */
function checkProvidesValue(response: string, userMessage: string): boolean {
  // Response should not be empty
  if (response.length < 20) {
    return false
  }

  // Response should not just say "I understand" or "Let me help"
  const lowValuePhrases = [
    'i understand',
    'let me help',
    'i can help',
    'i\'ll help',
    'working on it',
    'processing',
    'analyzing',
  ]

  const lowerResponse = response.toLowerCase()
  if (lowValuePhrases.some(phrase => lowerResponse.startsWith(phrase) && response.length < 100)) {
    return false
  }

  // Response should address the user's request
  const userKeywords = extractKeywords(userMessage)
  const responseKeywords = extractKeywords(response)
  const relevanceScore = calculateRelevance(userKeywords, responseKeywords)

  return relevanceScore > 0.2
}

/**
 * Add immediate value to response
 */
function addImmediateValue(response: string, userMessage: string): string {
  // If response is too short or doesn't provide value, add something useful
  if (response.length < 50) {
    return `${response}\n\nI'm handling: ${userMessage}`
  }

  return response
}

/**
 * Extract keywords from text
 */
function extractKeywords(text: string): string[] {
  const words = text.toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 3)
  
  const stopWords = new Set(['this', 'that', 'with', 'from', 'have', 'will', 'would', 'could', 'should'])
  return words.filter(w => !stopWords.has(w))
}

/**
 * Calculate relevance score
 */
function calculateRelevance(keywords1: string[], keywords2: string[]): number {
  if (keywords1.length === 0 || keywords2.length === 0) {
    return 0.5
  }

  const set1 = new Set(keywords1)
  const set2 = new Set(keywords2)
  
  let matches = 0
  for (const keyword of set1) {
    if (set2.has(keyword)) {
      matches++
    }
  }

  return matches / Math.max(keywords1.length, 1)
}

/**
 * Ensure proof or honesty
 */
export function ensureProofOrHonesty(
  response: string,
  hasProof: boolean,
  proofAvailable: boolean
): string {
  if (hasProof) {
    // Proof is available - ensure it's mentioned naturally
    if (!response.toLowerCase().includes('receipt') && 
        !response.toLowerCase().includes('proof') &&
        !response.toLowerCase().includes('done') &&
        !response.toLowerCase().includes('completed')) {
      return `${response}\n\nDone. I can show you the receipt if you'd like.`
    }
  } else if (!proofAvailable) {
    // No proof available - be honest about it
    if (!response.toLowerCase().includes('couldn\'t') &&
        !response.toLowerCase().includes('unable') &&
        !response.toLowerCase().includes('didn\'t')) {
      return `${response}\n\nNote: I couldn't get a receipt for this, so I can't prove it was done.`
    }
  }

  return response
}
