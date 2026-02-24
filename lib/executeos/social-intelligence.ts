/**
 * Social & Emotional Intelligence Layer
 * 
 * PHASE B — SOCIAL & EMOTIONAL INTELLIGENCE LAYER
 * 
 * Detects emotional states and adapts responses accordingly:
 * - Frustration
 * - Urgency
 * - Exploration vs decision
 * - Ego threat
 * - Overwhelm
 */

import type { RouterOutput } from './router'
import { getOpenAIClient } from '@/lib/openai'
import { executeModelCall } from './model-executor'
import { selectModel } from './model-router'

export interface EmotionalState {
  frustration: number // 0-1
  urgency: number // 0-1
  explorationMode: number // 0-1 (0 = decision, 1 = exploration)
  egoThreat: number // 0-1
  overwhelm: number // 0-1
  confusion: number // 0-1
  confidence: number // 0-1 (user's confidence in their request)
  effortAversion: number // 0-1 (ULTRA MASTER: Intent Depth)
  userSophistication: number // 0-1 (ULTRA MASTER: Intent Depth)
}

export interface SocialContext {
  emotionalState: EmotionalState
  detectedSignals: string[]
  recommendedAdaptations: ResponseAdaptations
}

export interface ResponseAdaptations {
  tone: 'reassuring' | 'calm' | 'supportive' | 'direct' | 'gentle' | 'neutral'
  verbosity: 'minimal' | 'concise' | 'normal' | 'detailed' | 'very_detailed'
  assertiveness: 'very_low' | 'low' | 'medium' | 'high' | 'very_high'
  clarificationAggressiveness: 'none' | 'low' | 'medium' | 'high'
  executionPush: 'none' | 'low' | 'medium' | 'high'
  speed: 'slow' | 'normal' | 'fast'
}

/**
 * Analyze emotional state from user message and conversation context
 */
export async function analyzeEmotionalState(
  message: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  routerOutput: RouterOutput
): Promise<EmotionalState> {
  // Quick heuristic-based detection first (fast path)
  const heuristicState = detectEmotionalStateHeuristics(message, conversationHistory)
  
  // If high confidence in heuristics, use them
  if (heuristicState.confidence > 0.8) {
    return heuristicState
  }

  // Otherwise, use LLM for deeper analysis
  try {
    const llmState = await detectEmotionalStateLLM(message, conversationHistory, routerOutput)
    // Merge heuristic and LLM results
    return mergeEmotionalStates(heuristicState, llmState)
  } catch (error) {
    console.warn('LLM emotional state detection failed, using heuristics:', error)
    return heuristicState
  }
}

/**
 * Heuristic-based emotional state detection (fast, no LLM)
 */
function detectEmotionalStateHeuristics(
  message: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>
): EmotionalState & { confidence: number } {
  const lower = message.toLowerCase()
  const recentHistory = conversationHistory.slice(-3).map(m => m.content.toLowerCase()).join(' ')

  // Frustration signals
  const frustrationSignals = [
    /(?:why|how come|this is|still|again|not working|broken|error|failed|doesn't work)/i,
    /(?:ugh|argh|frustrat|annoy|irritat|fed up|tired of)/i,
    /(?:can'?t|won'?t|doesn'?t|isn'?t).*work/i,
    /(?:help|please|urgent|asap|immediately)/i,
  ]
  const frustrationScore = frustrationSignals.reduce((max, pattern) => {
    const matches = (lower + ' ' + recentHistory).match(new RegExp(pattern, 'gi'))
    return Math.max(max, (matches?.length || 0) * 0.2)
  }, 0)

  // Urgency signals
  const urgencySignals = [
    /(?:urgent|asap|immediately|right now|now|quick|fast|hurry|deadline|due)/i,
    /(?:need|must|have to|required).*(?:now|today|soon)/i,
    /\d+\s*(?:min|hour|day).*(?:left|remaining|deadline)/i,
  ]
  const urgencyScore = Math.min(1, urgencySignals.reduce((max, pattern) => {
    const matches = lower.match(new RegExp(pattern, 'gi'))
    return Math.max(max, (matches?.length || 0) * 0.3)
  }, 0))

  // Exploration vs decision signals
  const explorationSignals = [
    /(?:what|how|why|explain|tell me|show me|learn|understand|curious|wondering)/i,
    /(?:options|alternatives|choices|compare|which|should i)/i,
  ]
  const decisionSignals = [
    /(?:do|make|create|send|execute|go ahead|proceed|yes|no|decide)/i,
    /(?:i want|i need|please do|just do)/i,
  ]

  // Effort aversion signals (ULTRA MASTER: Intent Depth)
  const effortAversionSignals = [
    /(?:don'?t want to|don'?t want|hate|boring|tedious|annoying|waste of time|too much work)/i,
    /(?:just|simply|easy|quick|fast|automate|handle|take care)/i,
    /(?:don'?t want to think|don'?t want to deal|don'?t want to handle)/i,
  ]
  const effortAversionScore = Math.min(1, effortAversionSignals.reduce((max, pattern) => {
    const matches = lower.match(new RegExp(pattern, 'gi'))
    return Math.max(max, (matches?.length || 0) * 0.3)
  }, 0))

  // User sophistication signals (ULTRA MASTER: Intent Depth)
  const sophisticationSignals = [
    /(?:api|endpoint|webhook|oauth|jwt|schema|database|sql|query|integration)/i,
    /(?:workflow|automation|pipeline|process|system|architecture)/i,
    /(?:technical|advanced|expert|professional|enterprise)/i,
  ]
  const sophisticationScore = Math.min(1, sophisticationSignals.reduce((max, pattern) => {
    const matches = lower.match(new RegExp(pattern, 'gi'))
    return Math.max(max, (matches?.length || 0) * 0.2)
  }, 0))

  const explorationScore = explorationSignals.reduce((sum, pattern) => {
    const matches = lower.match(new RegExp(pattern, 'gi'))
    return sum + (matches?.length || 0) * 0.15
  }, 0)
  const decisionScore = decisionSignals.reduce((sum, pattern) => {
    const matches = lower.match(new RegExp(pattern, 'gi'))
    return sum + (matches?.length || 0) * 0.15
  }, 0)
  const explorationMode = explorationScore > decisionScore ? Math.min(1, explorationScore) : Math.max(0, 1 - decisionScore)

  // Ego threat signals (user feels criticized or defensive)
  const egoThreatSignals = [
    /(?:no|wrong|incorrect|that's not|you're wrong|actually|but|however)/i,
    /(?:i know|i already|i told you|you should have|why didn't)/i,
    /(?:better|smarter|more|less).*(?:than|instead)/i,
  ]
  const egoThreatScore = Math.min(1, egoThreatSignals.reduce((max, pattern) => {
    const matches = lower.match(new RegExp(pattern, 'gi'))
    return Math.max(max, (matches?.length || 0) * 0.25)
  }, 0))

  // Overwhelm signals
  const overwhelmSignals = [
    /(?:too much|overwhelm|confus|complicated|complex|many|lots|all of|everything)/i,
    /(?:can'?t|unable|don'?t know|not sure|unsure|maybe|perhaps)/i,
    /(?:help|guidance|direction|where|what|how do i)/i,
  ]
  const overwhelmScore = Math.min(1, overwhelmSignals.reduce((max, pattern) => {
    const matches = lower.match(new RegExp(pattern, 'gi'))
    return Math.max(max, (matches?.length || 0) * 0.2)
  }, 0))

  // Confusion signals
  const confusionSignals = [
    /(?:confus|unclear|don'?t understand|what do you mean|huh|what|how|why)/i,
    /(?:not sure|unsure|maybe|perhaps|i think|i guess)/i,
    /\?{2,}/, // Multiple question marks
  ]
  const confusionScore = Math.min(1, confusionSignals.reduce((max, pattern) => {
    const matches = lower.match(new RegExp(pattern, 'gi'))
    return Math.max(max, (matches?.length || 0) * 0.2)
  }, 0))

  // User confidence (inverse of confusion + overwhelm)
  const userConfidence = Math.max(0, 1 - (confusionScore * 0.5 + overwhelmScore * 0.5))

  const emotionalState: EmotionalState = {
    frustration: Math.min(1, frustrationScore),
    urgency: Math.min(1, urgencyScore),
    explorationMode: Math.min(1, Math.max(0, explorationMode)),
    egoThreat: Math.min(1, egoThreatScore),
    overwhelm: Math.min(1, overwhelmScore),
    confusion: Math.min(1, confusionScore),
    confidence: Math.max(0, Math.min(1, userConfidence)),
    effortAversion: effortAversionScore,
    userSophistication: sophisticationScore,
  }

  return {
    ...emotionalState,
    confidence: 0.7, // Overall confidence in this detection (separate from user confidence)
  } as EmotionalState & { confidence: number }
}

/**
 * LLM-based emotional state detection (deeper analysis)
 */
async function detectEmotionalStateLLM(
  message: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
  routerOutput: RouterOutput
): Promise<EmotionalState> {
  const modelSelection = await selectModel({
    mode: 'THINK',
    domain: routerOutput.domain,
    difficultyScore: 0.5,
    budgetPolicy: 'moderate',
    userPreference: 'balanced',
  })

  const historyContext = conversationHistory.slice(-5).map(m => 
    `${m.role}: ${m.content}`
  ).join('\n')

  const prompt = `Analyze the emotional state of the user from their message and conversation context.

User message: "${message}"
Recent conversation:
${historyContext}

Rate each emotional dimension from 0.0 to 1.0:
- frustration: How frustrated/annoyed is the user?
- urgency: How urgent/time-sensitive is their request?
- explorationMode: 0 = wants decision/action, 1 = wants exploration/learning
- egoThreat: How defensive or ego-threatened does the user seem?
- overwhelm: How overwhelmed or overloaded does the user seem?
- confusion: How confused or uncertain is the user?
- confidence: How confident/clear is the user about what they want?

Return ONLY valid JSON:
{
  "frustration": 0.0-1.0,
  "urgency": 0.0-1.0,
  "explorationMode": 0.0-1.0,
  "egoThreat": 0.0-1.0,
  "overwhelm": 0.0-1.0,
  "confusion": 0.0-1.0,
  "confidence": 0.0-1.0
}`

  try {
    const result = await executeModelCall(modelSelection, {
      messages: [
        {
          role: 'system',
          content: 'You are an emotional intelligence analyzer. Analyze user emotional states accurately and return only valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      maxTokens: 200,
    })

    const content = result.content.trim()
    // Try to extract JSON from response
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      return {
        frustration: Math.max(0, Math.min(1, parsed.frustration || 0)),
        urgency: Math.max(0, Math.min(1, parsed.urgency || 0)),
        explorationMode: Math.max(0, Math.min(1, parsed.explorationMode || 0.5)),
        egoThreat: Math.max(0, Math.min(1, parsed.egoThreat || 0)),
        overwhelm: Math.max(0, Math.min(1, parsed.overwhelm || 0)),
        confusion: Math.max(0, Math.min(1, parsed.confusion || 0)),
        confidence: Math.max(0, Math.min(1, parsed.confidence || 0.5)),
        effortAversion: Math.max(0, Math.min(1, parsed.effortAversion || 0)),
        userSophistication: Math.max(0, Math.min(1, parsed.userSophistication || 0)),
      }
    }
  } catch (error) {
    console.warn('Failed to parse LLM emotional state:', error)
  }

  // Fallback to neutral
  return {
    frustration: 0,
    urgency: 0,
    explorationMode: 0.5,
    egoThreat: 0,
    overwhelm: 0,
    confusion: 0,
    confidence: 0.5,
    effortAversion: 0,
    userSophistication: 0,
  }
}

/**
 * Merge heuristic and LLM emotional states
 */
function mergeEmotionalStates(
  heuristic: EmotionalState & { confidence: number },
  llm: EmotionalState
): EmotionalState {
  const heuristicWeight = heuristic.confidence
  const llmWeight = 1 - heuristicWeight

  return {
    frustration: heuristic.frustration * heuristicWeight + llm.frustration * llmWeight,
    urgency: heuristic.urgency * heuristicWeight + llm.urgency * llmWeight,
    explorationMode: heuristic.explorationMode * heuristicWeight + llm.explorationMode * llmWeight,
    egoThreat: heuristic.egoThreat * heuristicWeight + llm.egoThreat * llmWeight,
    overwhelm: heuristic.overwhelm * heuristicWeight + llm.overwhelm * llmWeight,
    confusion: heuristic.confusion * heuristicWeight + llm.confusion * llmWeight,
    confidence: heuristic.confidence * heuristicWeight + llm.confidence * llmWeight,
    effortAversion: heuristic.effortAversion * heuristicWeight + llm.effortAversion * llmWeight,
    userSophistication: heuristic.userSophistication * heuristicWeight + llm.userSophistication * llmWeight,
  }
}

/**
 * Generate response adaptations based on emotional state
 */
export function generateResponseAdaptations(
  emotionalState: EmotionalState,
  routerOutput: RouterOutput
): ResponseAdaptations {
  const { frustration, urgency, explorationMode, egoThreat, overwhelm, confusion } = emotionalState

  // Tone selection
  let tone: ResponseAdaptations['tone'] = 'neutral'
  if (frustration > 0.6 || egoThreat > 0.6) {
    tone = 'reassuring'
  } else if (overwhelm > 0.6 || confusion > 0.6) {
    tone = 'supportive'
  } else if (urgency > 0.7) {
    tone = 'direct'
  } else if (explorationMode > 0.7) {
    tone = 'calm'
  } else {
    tone = 'neutral'
  }

  // Verbosity
  let verbosity: ResponseAdaptations['verbosity'] = 'normal'
  if (overwhelm > 0.7 || confusion > 0.7) {
    verbosity = 'concise' // Don't overwhelm further
  } else if (urgency > 0.7) {
    verbosity = 'minimal' // Get to the point
  } else if (explorationMode > 0.7) {
    verbosity = 'detailed' // More context for exploration
  } else if (frustration > 0.6) {
    verbosity = 'concise' // Don't add to frustration
  } else {
    verbosity = 'normal'
  }

  // Assertiveness
  let assertiveness: ResponseAdaptations['assertiveness'] = 'medium'
  if (egoThreat > 0.6) {
    assertiveness = 'very_low' // Be gentle, don't push
  } else if (frustration > 0.6) {
    assertiveness = 'low' // Don't add pressure
  } else if (urgency > 0.7) {
    assertiveness = 'high' // Be decisive
  } else if (explorationMode > 0.7) {
    assertiveness = 'low' // Let them explore
  } else {
    assertiveness = 'medium'
  }

  // Clarification aggressiveness
  let clarificationAggressiveness: ResponseAdaptations['clarificationAggressiveness'] = 'medium'
  if (confusion > 0.7 || overwhelm > 0.7) {
    clarificationAggressiveness = 'high' // Need to clarify
  } else if (urgency > 0.7) {
    clarificationAggressiveness = 'low' // Don't slow down
  } else if (egoThreat > 0.6) {
    clarificationAggressiveness = 'none' // Don't question them
  } else {
    clarificationAggressiveness = 'medium'
  }

  // Execution push
  let executionPush: ResponseAdaptations['executionPush'] = 'medium'
  if (explorationMode > 0.7) {
    executionPush = 'none' // They're exploring, not deciding
  } else if (confusion > 0.6 || overwhelm > 0.6) {
    executionPush = 'none' // They need clarity first
  } else if (frustration > 0.6) {
    executionPush = 'low' // Don't push when frustrated
  } else if (urgency > 0.7) {
    executionPush = 'high' // Urgent = execute
  } else {
    executionPush = 'medium'
  }

  // Speed
  let speed: ResponseAdaptations['speed'] = 'normal'
  if (urgency > 0.7) {
    speed = 'fast'
  } else if (confusion > 0.6 || overwhelm > 0.6) {
    speed = 'slow' // Give them time to process
  } else {
    speed = 'normal'
  }

  return {
    tone,
    verbosity,
    assertiveness,
    clarificationAggressiveness,
    executionPush,
    speed,
  }
}

/**
 * Get social context for a conversation turn
 */
export async function getSocialContext(
  message: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  routerOutput: RouterOutput
): Promise<SocialContext> {
  const emotionalState = await analyzeEmotionalState(message, conversationHistory, routerOutput)
  const recommendedAdaptations = generateResponseAdaptations(emotionalState, routerOutput)

  // Build detected signals list
  const detectedSignals: string[] = []
  if (emotionalState.frustration > 0.5) detectedSignals.push('frustration')
  if (emotionalState.urgency > 0.5) detectedSignals.push('urgency')
  if (emotionalState.explorationMode > 0.7) detectedSignals.push('exploration_mode')
  if (emotionalState.explorationMode < 0.3) detectedSignals.push('decision_mode')
  if (emotionalState.egoThreat > 0.5) detectedSignals.push('ego_threat')
  if (emotionalState.overwhelm > 0.5) detectedSignals.push('overwhelm')
  if (emotionalState.confusion > 0.5) detectedSignals.push('confusion')

  return {
    emotionalState,
    detectedSignals,
    recommendedAdaptations,
  }
}

/**
 * Apply social adaptations to response content
 */
export function applySocialAdaptations(
  content: string,
  adaptations: ResponseAdaptations,
  emotionalState: EmotionalState
): string {
  let adapted = content

  // Apply tone adjustments
  if (adaptations.tone === 'reassuring') {
    // Add reassuring phrases if not present
    if (!adapted.match(/(?:i understand|i see|that makes sense|no problem|don't worry)/i)) {
      adapted = `I understand. ${adapted}`
    }
  } else if (adaptations.tone === 'supportive') {
    if (!adapted.match(/(?:got it|i'm handling|i'm on it)/i)) {
      adapted = `Got it. I'm handling this. ${adapted}`
    }
  } else if (adaptations.tone === 'direct' && emotionalState.urgency > 0.7) {
    // Remove unnecessary words for urgency
    adapted = adapted.replace(/\b(?:i think|perhaps|maybe|possibly|might)\b/gi, '')
  }

  // Apply verbosity adjustments
  if (adaptations.verbosity === 'minimal') {
    // Remove filler words and shorten sentences
    adapted = adapted.replace(/\b(?:actually|basically|essentially|generally|typically)\b/gi, '')
    adapted = adapted.replace(/\s+/g, ' ').trim()
  } else if (adaptations.verbosity === 'concise') {
    // Remove redundant phrases
    adapted = adapted.replace(/\b(?:in other words|to put it another way|that is to say)\b/gi, '')
  } else if (adaptations.verbosity === 'detailed' && emotionalState.explorationMode > 0.7) {
    // Add context if exploring (keep it simple for now)
    // Could enhance with more context injection
  }

  // Apply assertiveness adjustments
  if (adaptations.assertiveness === 'very_low' || adaptations.assertiveness === 'low') {
    // Soften language
    adapted = adapted.replace(/\b(?:you must|you need to|you should|you have to)\b/gi, (match) => {
      return match.replace(/you/, 'you might want to')
    })
    adapted = adapted.replace(/\b(?:i recommend|i suggest)\b/gi, 'you could consider')
  } else if (adaptations.assertiveness === 'high' || adaptations.assertiveness === 'very_high') {
    // Strengthen language
    adapted = adapted.replace(/\b(?:maybe|perhaps|might|could)\b/gi, 'should')
  }

  // Apply speed adjustments (affects response structure)
  if (adaptations.speed === 'slow') {
    // Add pauses/breaks in long responses
    if (adapted.length > 200) {
      adapted = adapted.replace(/(\.\s+)/g, '$1\n\n')
    }
  }

  return adapted.trim()
}
