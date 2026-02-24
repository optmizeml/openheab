/**
 * Universal Router
 * 
 * Multi-dimensional routing with multiple axes:
 * - MODE (THINK/EXPLORE/PREPARE/EXECUTE)
 * - DOMAIN (sales, admin, research, creative, ops, personal, academic)
 * - CONFIDENCE (0-1)
 * - RISK LEVEL
 * - EXECUTION LIKELIHOOD
 */

import { IntelligenceMode } from './intelligence-modes'
import { classifyIntentShape, type IntentShapeClassification } from './intent-shape-classifier'

export type Domain = 
  | 'sales'
  | 'admin'
  | 'research'
  | 'creative'
  | 'ops'
  | 'personal'
  | 'academic'
  | 'unknown'

export type RiskLevel = 'low' | 'medium' | 'high'

export interface RouterOutput {
  mode: IntelligenceMode
  domain: Domain
  confidence: number
  riskLevel: RiskLevel
  executionLikelihood: number
  requiresClarification: boolean
  clarificationQuestion?: string
  clarificationChips?: string[]
  reasoning: string
  intentShape?: IntentShapeClassification // PHASE 3: Intent shape classification
}

export interface RouterInput {
  message: string
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>
  userPreferences?: {
    verbosity?: 'low' | 'medium' | 'high'
    initiative?: 'low' | 'medium' | 'high'
    preferredMode?: IntelligenceMode
  }
}

const CONFIDENCE_THRESHOLD = 0.75
const EXECUTION_CONFIDENCE_THRESHOLD = 0.95 // Beta strict

/**
 * Route user message to appropriate mode
 */
export async function routeMessage(input: RouterInput): Promise<RouterOutput> {
  // TODO: Implement LLM-based routing with structured output
  // For now, use rule-based routing as fallback
  
  const message = input.message.toLowerCase()
  
  // Execution keywords (explicit intent)
  const executeKeywords = [
    'send', 'post', 'schedule', 'book', 'create', 'update', 'delete',
    'apply', 'submit', 'publish', 'share', 'invite', 'message',
    'email', 'call', 'text', 'dm', 'tweet', 'publish',
  ]
  
  // Think keywords (pure cognition)
  const thinkKeywords = [
    'write', 'draft', 'script', 'explain', 'describe', 'brainstorm',
    'ideate', 'think', 'reason', 'analyze', 'compare', 'contrast',
    'rewrite', 'edit', 'improve', 'suggest', 'recommend',
  ]
  
  // Explore keywords (research/discovery)
  const exploreKeywords = [
    'research', 'find', 'discover', 'investigate', 'explore', 'search',
    'look up', 'figure out', 'learn about', 'what is', 'who is',
    'compare', 'analyze', 'synthesize',
  ]
  
  // Prepare keywords (planning)
  const prepareKeywords = [
    'plan', 'strategy', 'outline', 'roadmap', 'checklist', 'steps',
    'approach', 'method', 'process', 'workflow',
  ]
  
  // Check for explicit execution intent
  const hasExecuteIntent = executeKeywords.some(kw => message.includes(kw))
  const hasThinkIntent = thinkKeywords.some(kw => message.includes(kw))
  const hasExploreIntent = exploreKeywords.some(kw => message.includes(kw))
  const hasPrepareIntent = prepareKeywords.some(kw => message.includes(kw))
  
  // Determine mode
  let mode: IntelligenceMode = 'THINK'
  let confidence = 0.7
  let executionLikelihood = 0
  
  if (hasExecuteIntent && !hasThinkIntent) {
    mode = 'EXECUTE'
    confidence = 0.9
    executionLikelihood = 0.9
  } else if (hasExploreIntent && !hasExecuteIntent) {
    mode = 'EXPLORE'
    confidence = 0.85
    executionLikelihood = 0
  } else if (hasPrepareIntent && !hasExecuteIntent) {
    mode = 'PREPARE'
    confidence = 0.8
    executionLikelihood = 0
  } else if (hasThinkIntent) {
    mode = 'THINK'
    confidence = 0.9
    executionLikelihood = 0
  }
  
  // Determine domain
  const domain = determineDomain(message)
  
  // Determine risk level
  const riskLevel = determineRiskLevel(mode, message)
  
  // PHASE 3: Classify intent shape
  let intentShape: IntentShapeClassification | undefined
  try {
    intentShape = await classifyIntentShape({
      message: input.message,
      conversationHistory: input.conversationHistory,
      routerOutput: {
        mode: mode as 'THINK' | 'PREPARE' | 'EXECUTE',
        domain: determineDomain(message) as 'sales' | 'admin' | 'research' | 'creative' | 'ops' | 'personal' | 'academic' | 'unknown',
        actionability: 'pure_content' as const,
        confidence: {
          mode: confidence,
          domain: confidence,
          actionability: confidence,
        },
        reasoning: {
          mode: 'temp',
          domain: 'temp',
          actionability: 'temp',
        },
        requiresClarification: false,
      } as any,
    })
  } catch (error) {
    console.warn('Intent shape classification failed:', error)
  }
  
  // Check if clarification needed
  const requiresClarification = confidence < CONFIDENCE_THRESHOLD || 
    (mode === 'EXECUTE' && executionLikelihood < EXECUTION_CONFIDENCE_THRESHOLD)
  
  let clarificationQuestion: string | undefined
  let clarificationChips: string[] | undefined
  
  if (requiresClarification) {
    if (mode === 'EXECUTE' && executionLikelihood < EXECUTION_CONFIDENCE_THRESHOLD) {
      clarificationQuestion = 'Do you want me to actually execute this, or just plan it?'
      clarificationChips = ['Just plan it', 'Actually execute', 'Write it first']
    } else if (confidence < CONFIDENCE_THRESHOLD) {
      clarificationQuestion = 'Could you clarify what you\'d like me to do?'
      clarificationChips = ['Write/think', 'Research/explore', 'Plan', 'Execute']
    }
  }
  
  return {
    mode,
    domain: determineDomain(message),
    confidence,
    riskLevel,
    executionLikelihood,
    requiresClarification,
    clarificationQuestion,
    clarificationChips,
    intentShape,
    reasoning: `Mode: ${mode}, Domain: ${determineDomain(message)}, Confidence: ${confidence.toFixed(2)}${intentShape ? `, Shape: ${intentShape.shape}` : ''}`,
  }
}

function determineDomain(message: string): Domain {
  const domainKeywords: Record<Domain, string[]> = {
    sales: ['sales', 'pitch', 'client', 'customer', 'lead', 'prospect', 'revenue'],
    admin: ['calendar', 'meeting', 'schedule', 'email', 'task', 'todo'],
    research: ['research', 'study', 'analyze', 'investigate', 'find'],
    creative: ['write', 'script', 'story', 'creative', 'content', 'blog'],
    ops: ['automate', 'workflow', 'process', 'system', 'operation'],
    personal: ['personal', 'reminder', 'habit', 'routine'],
    academic: ['essay', 'paper', 'thesis', 'academic', 'study'],
    unknown: [],
  }
  
  for (const [domain, keywords] of Object.entries(domainKeywords)) {
    if (keywords.some(kw => message.includes(kw))) {
      return domain as Domain
    }
  }
  
  return 'unknown'
}

function determineRiskLevel(mode: IntelligenceMode, message: string): RiskLevel {
  if (mode !== 'EXECUTE') {
    return 'low'
  }
  
  const highRiskKeywords = [
    'delete', 'remove', 'cancel', 'refund', 'charge', 'payment',
    'send to all', 'everyone', 'bulk', 'mass',
  ]
  
  const mediumRiskKeywords = [
    'send', 'post', 'publish', 'share', 'schedule',
  ]
  
  if (highRiskKeywords.some(kw => message.includes(kw))) {
    return 'high'
  }
  
  if (mediumRiskKeywords.some(kw => message.includes(kw))) {
    return 'medium'
  }
  
  return 'low'
}
