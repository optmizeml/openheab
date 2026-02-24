/**
 * Remove ChatGPT Energy
 * 
 * PHASE C1: Remove ChatGPT-style responses
 * 
 * Ensures every response has:
 * 1. Ownership language ("Got it. I'm handling this.")
 * 2. Immediate value (actual content, not just acknowledgment)
 * 3. Next step/outcome (what happens next)
 * 
 * Removes:
 * - Generic questions ("Would you like", "Can I help")
 * - Empty acknowledgements ("I understand", "That makes sense")
 * - Vague responses without value
 */

import { getOpenAIClient } from '@/lib/openai'

export interface ChatGPTEnergyCheck {
  hasOwnership: boolean
  hasImmediateValue: boolean
  hasNextStep: boolean
  hasChatGPTQuestions: boolean
  hasEmptyAcknowledgement: boolean
  issues: string[]
  score: number // 0.0 - 1.0
}

/**
 * Check if response has ChatGPT energy
 */
export function checkChatGPTEnergy(response: string): ChatGPTEnergyCheck {
  const lowerResponse = response.toLowerCase().trim()
  const issues: string[] = []
  let score = 1.0

  // Check 1: Ownership language
  const ownershipPhrases = [
    'got it',
    "i'm handling",
    "i'm on it",
    'handling',
    'taking care',
    'on it',
    'got this',
  ]
  const hasOwnership = ownershipPhrases.some(phrase => 
    lowerResponse.startsWith(phrase) || 
    lowerResponse.includes(phrase) ||
    lowerResponse.match(new RegExp(`^${phrase}[.,!]?`, 'i'))
  )
  
  if (!hasOwnership && response.length > 50) {
    issues.push('Missing ownership language - should start with "Got it. I\'m handling this." or similar')
    score -= 0.3
  }

  // Check 2: Immediate value (not just acknowledgment)
  const emptyAcknowledgements = [
    'i understand',
    'that makes sense',
    'i see',
    'okay',
    'ok',
    'got it', // Only if it's the ONLY thing
    'understood',
    'noted',
  ]
  
  const isOnlyAcknowledgement = emptyAcknowledgements.some(phrase => {
    const regex = new RegExp(`^${phrase}[.,!]?\\s*$`, 'i')
    return regex.test(lowerResponse) || (lowerResponse.startsWith(phrase) && response.length < 100)
  })
  
  if (isOnlyAcknowledgement) {
    issues.push('Response is only an empty acknowledgement - needs actual content')
    score -= 0.5
  }

  // Check if response provides actual value (not just "I'll help" or "Let me")
  const lowValueStarts = [
    'i can help',
    'i\'ll help',
    'let me help',
    'i will help',
    'i can assist',
    'i\'ll assist',
    'let me assist',
  ]
  
  const startsWithLowValue = lowValueStarts.some(phrase => 
    lowerResponse.startsWith(phrase) && response.length < 150
  )
  
  if (startsWithLowValue) {
    issues.push('Response starts with low-value phrase - needs immediate content, not promises')
    score -= 0.4
  }

  // Check 3: ChatGPT-style questions
  const chatgptQuestions = [
    'would you like',
    'can i help',
    'how can i',
    'what would you',
    'is there anything',
    'do you want',
    'would you want',
    'shall i',
    'should i',
  ]
  
  const hasChatGPTQuestions = chatgptQuestions.some(question => 
    lowerResponse.includes(question)
  )
  
  if (hasChatGPTQuestions) {
    issues.push('Contains ChatGPT-style question - use ownership language instead')
    score -= 0.3
  }

  // Check 4: Next step/outcome (for longer responses)
  const continuationPhrases = [
    'next, i\'ll',
    "i'll adjust",
    'i\'ll continue',
    'handling',
    'taking care',
    'will handle',
    'will take care',
    'on it',
  ]
  
  const hasNextStep = continuationPhrases.some(phrase => 
    lowerResponse.includes(phrase)
  )
  
  // Next step is nice-to-have for longer responses, not required
  const hasImmediateValue = response.length > 50 && !isOnlyAcknowledgement && !startsWithLowValue

  return {
    hasOwnership,
    hasImmediateValue,
    hasNextStep,
    hasChatGPTQuestions,
    hasEmptyAcknowledgement: isOnlyAcknowledgement,
    issues,
    score: Math.max(0, score),
  }
}

/**
 * Remove ChatGPT energy from response
 */
export async function removeChatGPTEnergy(
  response: string,
  userMessage: string,
  mode: 'THINK' | 'PREPARE' | 'EXECUTE' = 'THINK'
): Promise<string> {
  const check = checkChatGPTEnergy(response)
  
  // If score is high enough, return as-is
  if (check.score >= 0.8 && check.issues.length === 0) {
    return response
  }

  // If response is too short or empty, add value
  if (response.length < 50 || check.hasEmptyAcknowledgement) {
    return addOwnershipAndValue(response, userMessage, mode)
  }

  // If missing ownership, add it
  if (!check.hasOwnership) {
    return addOwnershipPrefix(response, mode)
  }

  // If has ChatGPT questions, remove them
  if (check.hasChatGPTQuestions) {
    return removeChatGPTQuestions(response)
  }

  // If missing next step for longer responses, add it
  if (response.length > 200 && !check.hasNextStep) {
    return addNextStep(response, mode)
  }

  // If multiple issues, use LLM to fix
  if (check.issues.length > 1) {
    return await fixWithLLM(response, userMessage, mode, check.issues)
  }

  return response
}

/**
 * Add ownership prefix to response
 */
function addOwnershipPrefix(response: string, mode: 'THINK' | 'PREPARE' | 'EXECUTE'): string {
  const ownershipStatements = [
    'Got it. I\'m handling this.',
    'I\'m on it.',
    'Handling this now.',
    'Taking care of this.',
  ]
  
  const randomOwnership = ownershipStatements[Math.floor(Math.random() * ownershipStatements.length)]
  
  // Don't add if response already starts with similar phrase
  const lowerResponse = response.toLowerCase()
  if (lowerResponse.startsWith('got it') || 
      lowerResponse.startsWith("i'm") || 
      lowerResponse.startsWith('handling')) {
    return response
  }
  
  return `${randomOwnership}\n\n${response}`
}

/**
 * Add ownership and immediate value
 */
function addOwnershipAndValue(
  response: string,
  userMessage: string,
  mode: 'THINK' | 'PREPARE' | 'EXECUTE'
): string {
  const ownership = 'Got it. I\'m handling this.'
  
  if (mode === 'THINK') {
    return `${ownership}\n\n${response || `Working on: ${userMessage}`}`
  }
  
  return `${ownership}\n\n${response || 'Processing your request...'}`
}

/**
 * Remove ChatGPT-style questions
 */
function removeChatGPTQuestions(response: string): string {
  const chatgptPatterns = [
    /would you like to/gi,
    /can i help you/gi,
    /how can i help/gi,
    /what would you like/gi,
    /is there anything else/gi,
    /do you want me to/gi,
    /shall i/gi,
    /should i/gi,
  ]
  
  let cleaned = response
  for (const pattern of chatgptPatterns) {
    cleaned = cleaned.replace(pattern, '')
  }
  
  // Clean up extra spaces
  cleaned = cleaned.replace(/\s+/g, ' ').trim()
  
  // If response became too short, add ownership
  if (cleaned.length < 50) {
    return addOwnershipPrefix(cleaned, 'THINK')
  }
  
  return cleaned
}

/**
 * Add next step to response
 */
function addNextStep(response: string, mode: 'THINK' | 'PREPARE' | 'EXECUTE'): string {
  const nextStepPhrases = [
    "I'll adjust if needed.",
    'Handling this now.',
    'Taking care of it.',
  ]
  
  const randomNextStep = nextStepPhrases[Math.floor(Math.random() * nextStepPhrases.length)]
  
  // Don't add if already ends with similar phrase
  const lowerResponse = response.toLowerCase()
  if (lowerResponse.endsWith('adjust') || 
      lowerResponse.endsWith('handling') || 
      lowerResponse.endsWith('taking care')) {
    return response
  }
  
  return `${response}\n\n${randomNextStep}`
}

/**
 * Fix multiple issues with LLM
 */
async function fixWithLLM(
  response: string,
  userMessage: string,
  mode: 'THINK' | 'PREPARE' | 'EXECUTE',
  issues: string[]
): Promise<string> {
  const openai = getOpenAIClient()
  
  const prompt = `Fix this response to remove ChatGPT energy:

User Request: "${userMessage}"
Mode: ${mode}
Original Response:
${response}

Issues to fix:
${issues.map(i => `- ${i}`).join('\n')}

Rules:
1. Start with ownership: "Got it. I'm handling this." or "I'm on it."
2. Provide immediate value - actual content, not just acknowledgment
3. Remove all ChatGPT-style questions ("Would you like", "Can I help", etc.)
4. End with next step or continuation if response is long
5. Be confident and final - no vague language
6. For THINK mode: content only, no execution language

Return the fixed response directly (no JSON, no explanation).`

  try {
    const result = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a response editor. Remove ChatGPT energy and add ownership language, immediate value, and next steps.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
    })

    const fixed = result.choices[0]?.message?.content || response
    
    // Verify fix worked
    const recheck = checkChatGPTEnergy(fixed)
    if (recheck.score > checkChatGPTEnergy(response).score) {
      return fixed
    }
    
    return response
  } catch (error) {
    console.warn('LLM fix failed:', error)
    return response
  }
}
