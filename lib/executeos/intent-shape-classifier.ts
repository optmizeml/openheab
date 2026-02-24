/**
 * Intent Shape Classifier
 * 
 * PHASE 3 — INTENT SHAPE CLASSIFIER
 * 
 * Classifies the shape/nature of user intent:
 * - exploratory: open-ended discovery, research, "figure out"
 * - instructional: direct commands, "do this"
 * - evaluative: asking for assessment, "what do you think"
 * - creative: content generation, brainstorming, ideation
 * - delegative: handing off responsibility, "handle this"
 * - urgent: time-sensitive, immediate action needed
 * 
 * Uses this to adapt:
 * - tone (formal/casual/urgent)
 * - speed (fast/thorough)
 * - depth (surface/deep)
 */

import { IntelligenceMode } from './intelligence-modes'
import { RouterOutput } from './router'
import { getOpenAIClient } from '@/lib/openai'

export type IntentShape = 
  | 'exploratory'
  | 'instructional'
  | 'evaluative'
  | 'creative'
  | 'delegative'
  | 'urgent'

export interface IntentShapeClassification {
  shape: IntentShape
  confidence: number // 0-1
  reasoning: string
  // Adaptation hints
  preferredTone: 'formal' | 'casual' | 'urgent' | 'friendly' | 'professional'
  preferredSpeed: 'fast' | 'normal' | 'thorough'
  preferredDepth: 'surface' | 'moderate' | 'deep'
}

export interface IntentShapeContext {
  message: string
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>
  routerOutput?: RouterOutput
}

/**
 * Classify intent shape from user message
 */
export async function classifyIntentShape(
  context: IntentShapeContext
): Promise<IntentShapeClassification> {
  const { message, conversationHistory, routerOutput } = context

  // Phase 1: Deterministic keyword-based classification
  const deterministicResult = performDeterministicClassification(message)
  if (deterministicResult.confidence > 0.8) {
    return deterministicResult
  }

  // Phase 2: LLM-based classification for nuanced cases
  return await performLLMClassification(message, conversationHistory, routerOutput)
}

/**
 * Perform deterministic keyword-based classification
 */
function performDeterministicClassification(
  message: string
): IntentShapeClassification {
  const lowerMessage = message.toLowerCase()

  // Urgent keywords (highest priority)
  const urgentKeywords = [
    'urgent', 'asap', 'immediately', 'right now', 'quickly', 'hurry',
    'emergency', 'critical', 'important', 'deadline', 'due today',
  ]
  if (urgentKeywords.some(kw => lowerMessage.includes(kw))) {
    return {
      shape: 'urgent',
      confidence: 0.9,
      reasoning: 'Detected urgent keywords',
      preferredTone: 'urgent',
      preferredSpeed: 'fast',
      preferredDepth: 'surface',
    }
  }

  // Exploratory keywords
  const exploratoryKeywords = [
    'research', 'find out', 'discover', 'explore', 'investigate',
    'figure out', 'learn about', 'what is', 'who is', 'how does',
    'compare', 'analyze', 'understand',
  ]
  if (exploratoryKeywords.some(kw => lowerMessage.includes(kw))) {
    return {
      shape: 'exploratory',
      confidence: 0.85,
      reasoning: 'Detected exploratory keywords',
      preferredTone: 'professional',
      preferredSpeed: 'thorough',
      preferredDepth: 'deep',
    }
  }

  // Instructional keywords
  const instructionalKeywords = [
    'send', 'create', 'schedule', 'book', 'post', 'publish',
    'do', 'make', 'build', 'set up', 'configure', 'execute',
    'run', 'start', 'stop', 'delete', 'update', 'change',
  ]
  if (instructionalKeywords.some(kw => lowerMessage.includes(kw))) {
    return {
      shape: 'instructional',
      confidence: 0.85,
      reasoning: 'Detected instructional keywords',
      preferredTone: 'professional',
      preferredSpeed: 'normal',
      preferredDepth: 'moderate',
    }
  }

  // Evaluative keywords
  const evaluativeKeywords = [
    'what do you think', 'should i', 'is this good', 'review',
    'evaluate', 'assess', 'opinion', 'advice', 'recommend',
    'better', 'best', 'compare', 'which',
  ]
  if (evaluativeKeywords.some(kw => lowerMessage.includes(kw))) {
    return {
      shape: 'evaluative',
      confidence: 0.8,
      reasoning: 'Detected evaluative keywords',
      preferredTone: 'friendly',
      preferredSpeed: 'normal',
      preferredDepth: 'moderate',
    }
  }

  // Creative keywords
  const creativeKeywords = [
    'write', 'draft', 'create', 'brainstorm', 'ideate',
    'script', 'story', 'content', 'design', 'come up with',
    'generate', 'imagine', 'think of',
  ]
  if (creativeKeywords.some(kw => lowerMessage.includes(kw))) {
    return {
      shape: 'creative',
      confidence: 0.8,
      reasoning: 'Detected creative keywords',
      preferredTone: 'casual',
      preferredSpeed: 'normal',
      preferredDepth: 'moderate',
    }
  }

  // Delegative keywords
  const delegativeKeywords = [
    'handle', 'take care of', 'manage', 'oversee', 'own',
    'you do it', 'you handle', 'you take', 'delegate',
    'assign', 'give you', 'your responsibility',
  ]
  if (delegativeKeywords.some(kw => lowerMessage.includes(kw))) {
    return {
      shape: 'delegative',
      confidence: 0.85,
      reasoning: 'Detected delegative keywords',
      preferredTone: 'professional',
      preferredSpeed: 'normal',
      preferredDepth: 'deep',
    }
  }

  // Default: instructional (most common)
  return {
    shape: 'instructional',
    confidence: 0.5,
    reasoning: 'Default classification',
    preferredTone: 'professional',
    preferredSpeed: 'normal',
    preferredDepth: 'moderate',
  }
}

/**
 * Perform LLM-based classification for nuanced cases
 */
async function performLLMClassification(
  message: string,
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>,
  routerOutput?: RouterOutput
): Promise<IntentShapeClassification> {
  const openai = getOpenAIClient()

  const prompt = `Classify the intent shape of this user message:

User Message: "${message}"
${routerOutput ? `Mode: ${routerOutput.mode}\nDomain: ${routerOutput.domain}` : ''}

Intent shapes:
1. exploratory - open-ended discovery, research, "figure out"
2. instructional - direct commands, "do this"
3. evaluative - asking for assessment, "what do you think"
4. creative - content generation, brainstorming, ideation
5. delegative - handing off responsibility, "handle this"
6. urgent - time-sensitive, immediate action needed

Return JSON:
{
  "shape": "exploratory" | "instructional" | "evaluative" | "creative" | "delegative" | "urgent",
  "confidence": 0.0-1.0,
  "reasoning": "brief explanation",
  "preferredTone": "formal" | "casual" | "urgent" | "friendly" | "professional",
  "preferredSpeed": "fast" | "normal" | "thorough",
  "preferredDepth": "surface" | "moderate" | "deep"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an intent shape classifier. Classify user messages by their intent shape and suggest appropriate tone, speed, and depth adaptations.',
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
      return performDeterministicClassification(message)
    }

    const parsed = JSON.parse(content)
    
    return {
      shape: parsed.shape || 'instructional',
      confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0.7,
      reasoning: parsed.reasoning || 'LLM classification',
      preferredTone: parsed.preferredTone || 'professional',
      preferredSpeed: parsed.preferredSpeed || 'normal',
      preferredDepth: parsed.preferredDepth || 'moderate',
    }
  } catch (error) {
    console.warn('LLM intent shape classification failed:', error)
    return performDeterministicClassification(message)
  }
}

/**
 * Adapt tone based on intent shape
 */
export function adaptToneForIntentShape(
  baseTone: string,
  intentShape: IntentShapeClassification
): string {
  switch (intentShape.preferredTone) {
    case 'urgent':
      return baseTone.replace(/please/gi, '').replace(/would you/gi, 'can you').trim()
    case 'casual':
      return baseTone.replace(/I will/gi, "I'll").replace(/cannot/gi, "can't")
    case 'friendly':
      return baseTone.replace(/I will/gi, "I'd be happy to").replace(/execute/gi, 'handle')
    default:
      return baseTone
  }
}

/**
 * Determine response speed based on intent shape
 */
export function getResponseSpeedForIntentShape(
  intentShape: IntentShapeClassification
): 'fast' | 'normal' | 'thorough' {
  return intentShape.preferredSpeed
}

/**
 * Determine response depth based on intent shape
 */
export function getResponseDepthForIntentShape(
  intentShape: IntentShapeClassification
): 'surface' | 'moderate' | 'deep' {
  return intentShape.preferredDepth
}

/**
 * Generate system prompt adaptation based on intent shape
 */
export function adaptSystemPromptForIntentShape(
  basePrompt: string,
  intentShape: IntentShapeClassification
): string {
  let adapted = basePrompt

  // Add tone guidance
  switch (intentShape.preferredTone) {
    case 'urgent':
      adapted += '\n\nTone: Be direct and concise. Skip pleasantries. Focus on action.'
      break
    case 'casual':
      adapted += '\n\nTone: Be conversational and friendly. Use contractions.'
      break
    case 'friendly':
      adapted += '\n\nTone: Be warm and helpful. Show enthusiasm.'
      break
    case 'professional':
      adapted += '\n\nTone: Be professional and clear. Use formal language.'
      break
  }

  // Add speed guidance
  switch (intentShape.preferredSpeed) {
    case 'fast':
      adapted += '\n\nSpeed: Respond quickly. Skip unnecessary details. Get to the point.'
      break
    case 'thorough':
      adapted += '\n\nSpeed: Take time to be comprehensive. Include all relevant details.'
      break
  }

  // Add depth guidance
  switch (intentShape.preferredDepth) {
    case 'surface':
      adapted += '\n\nDepth: Provide a high-level overview. Skip deep explanations.'
      break
    case 'deep':
      adapted += '\n\nDepth: Provide comprehensive analysis. Include background context and reasoning.'
      break
  }

  return adapted
}
