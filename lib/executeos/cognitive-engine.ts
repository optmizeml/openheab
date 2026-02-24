/**
 * ChatGPT-Grade Cognitive Engine
 * 
 * Upgrades THINK mode to ChatGPT parity:
 * - Longer reasoning chains
 * - Higher creativity temperature
 * - Rhetorical structure
 * - Tone adaptation
 * - Audience adaptation
 * - Script frameworks
 * - Story arcs
 * - Persuasion heuristics
 * - Educational scaffolding
 */

import { ThinkModeConfig, DEFAULT_THINK_CONFIG } from './intelligence-modes'
import { getOpenAIClient } from '@/lib/openai'
import { getPersonaPreferences, applyPersonaToPrompt } from './persona-continuity'
import { deepThink } from './deep-think-mode'
import { creativeFluency } from './creative-fluency-mode'

export interface CognitiveResponse {
  content: string
  reasoning?: string
  structure?: {
    introduction?: string
    body?: string[]
    conclusion?: string
  }
  tone: string
  quality: {
    completeness: number
    relevance: number
    clarity: number
    creativity: number
  }
}

export interface CognitiveRequest {
  message: string
  config?: Partial<ThinkModeConfig>
  context?: {
    audience?: string
    purpose?: string
    constraints?: string[]
  }
}

/**
 * Generate ChatGPT-grade cognitive response
 * 
 * PHASE A: Enhanced with Deep Think, Creative Fluency, and Persona Continuity
 */
export async function generateCognitiveResponse(
  request: CognitiveRequest,
  userId?: string
): Promise<CognitiveResponse> {
  const config = { ...DEFAULT_THINK_CONFIG, ...request.config }
  const openai = getOpenAIClient()
  
  // Get persona preferences if userId provided
  const persona = userId ? await getPersonaPreferences(userId) : null
  
  // Check if this is a creative request
  const isCreativeRequest = request.message.toLowerCase().match(/\b(write|create|draft|compose)\b.*\b(story|poem|fiction|narrative|creative|artistic)\b/i)
  const isDeepThinkRequest = request.message.toLowerCase().match(/\b(prove|reason|analyze|explain|logic|philosophy|math)\b/i)
  
  // Route to appropriate mode
  if (isCreativeRequest) {
    // Creative Fluency Mode
    const creativeResponse = await creativeFluency({
      message: request.message,
      style: 'narrative',
      allowRisk: config.temperature > 0.8,
      length: 'medium',
    })
    
    return {
      content: creativeResponse.content,
      tone: config.tone || 'professional',
      quality: {
        completeness: 0.9,
        relevance: 0.9,
        clarity: 0.8,
        creativity: 0.95,
      },
    }
  }
  
  if (isDeepThinkRequest) {
    // Deep Think Mode
    const deepResponse = await deepThink({
      message: request.message,
      reasoningDepth: 'deep',
      chainOfThought: true,
      config,
    })
    
    return {
      content: deepResponse.content,
      reasoning: Array.isArray(deepResponse.reasoning) ? deepResponse.reasoning.join('\n') : (deepResponse.reasoning || ''),
      tone: config.tone || 'professional',
      quality: {
        completeness: deepResponse.confidence,
        relevance: 0.9,
        clarity: 0.9,
        creativity: 0.7,
      },
    }
  }
  
  // Standard cognitive response with persona
  let systemPrompt = `You are a responsibility operator. The user delegated a content task to you. Deliver it immediately with ownership and confidence.

RESPONSE STRUCTURE (MANDATORY):
1. Ownership: "Got it. I'm handling this." or "I'm on it." - MUST be first line
2. Result: The content itself - scripts, drafts, explanations, ideas - MUST provide immediate value
3. Continuation: "I'll adjust if needed." or "Handling this now." - for longer responses

CRITICAL RULES (NON-NEGOTIABLE):
- Start with ownership statement - NO EXCEPTIONS
- Provide immediate value - actual content, NOT just "I understand" or "That makes sense"
- Generate high-quality, creative content
- Use appropriate tone and style for the audience
- Be clear, concise, and engaging
- NO execution language (no "I will", "I'll send", etc.)
- NO planning or step-by-step breakdowns unless explicitly requested
- NO ChatGPT questions: "Would you like", "Can I help", "How can I", "What would you" - ALL BANNED
- NO empty acknowledgements - every response must have actual content
- Every response must feel final and usable immediately`

  if (config.tone) {
    systemPrompt += `\n\nTone: ${config.tone}`
  }

  if (request.context?.audience) {
    systemPrompt += `\n\nAudience: ${request.context.audience}`
  }

  if (request.context?.purpose) {
    systemPrompt += `\n\nPurpose: ${request.context.purpose}`
  }

  if (request.context?.constraints && request.context.constraints.length > 0) {
    systemPrompt += `\n\nConstraints:\n${request.context.constraints.map(c => `- ${c}`).join('\n')}`
  }
  
  // Apply persona preferences
  systemPrompt = applyPersonaToPrompt(systemPrompt, persona)
  
  // Call LLM with higher temperature for creativity
  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: request.message },
    ],
    temperature: config.temperature,
    max_tokens: config.maxTokens,
  })
  
  const content = response.choices[0]?.message?.content || ''
  
  // Calculate quality metrics
  const quality = {
    completeness: Math.min(1, content.length / 500), // Normalize to 500 chars
    relevance: 0.9, // TODO: Calculate relevance using embedding similarity
    clarity: content.length > 100 && content.split('.').length > 3 ? 0.9 : 0.7,
    creativity: config.temperature > 0.7 ? 0.9 : 0.7,
  }
  
  return {
    content,
    tone: config.tone || 'professional',
    quality,
  }
}

/**
 * Response Quality Gate
 * 
 * Checks completeness, relevance, clarity
 */
export function checkResponseQuality(response: CognitiveResponse): {
  passes: boolean
  issues: string[]
  score: number
} {
  const issues: string[] = []
  let score = 0
  
  // Check completeness
  if (response.content.length < 100) {
    issues.push('Response too short')
  } else {
    score += 0.25
  }
  
  // Check relevance (heuristic)
  if (response.content.length > 0) {
    score += 0.25
  }
  
  // Check clarity (heuristic - no excessive jargon)
  const jargonCount = (response.content.match(/\b(execution|pipeline|capability|connector)\b/gi) || []).length
  if (jargonCount > 3) {
    issues.push('Too much technical jargon')
  } else {
    score += 0.25
  }
  
  // Check creativity (heuristic)
  if (response.content.length > 500) {
    score += 0.25
  }
  
  return {
    passes: score >= 0.75,
    issues,
    score,
  }
}

/**
 * Self-Critique
 * 
 * Silent critique and auto-revision (max 1 pass)
 */
export async function selfCritique(
  response: CognitiveResponse,
  originalRequest: CognitiveRequest
): Promise<CognitiveResponse | null> {
  const quality = checkResponseQuality(response)
  
  if (quality.passes) {
    return null // No revision needed
  }
  
  // Use LLM to critique and revise
  const openai = getOpenAIClient()
  
  const critiquePrompt = `Review this response and improve it. Original request: "${originalRequest.message}"

Current response:
${response.content}

Issues identified:
${quality.issues.join('\n')}

Provide an improved version that addresses these issues while maintaining the original intent and tone.`
  
  try {
    const critiqueResponse = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a quality reviewer. Improve the response while maintaining its intent and tone.' },
        { role: 'user', content: critiquePrompt },
      ],
      temperature: 0.3, // Lower temperature for revision
      max_tokens: originalRequest.config?.maxTokens || 4000,
    })
    
    const revisedContent = critiqueResponse.choices[0]?.message?.content || response.content
    
    return {
      ...response,
      content: revisedContent,
    }
  } catch (error) {
    console.warn('Self-critique failed:', error)
    return null // Return null on error, don't break the flow
  }
}
