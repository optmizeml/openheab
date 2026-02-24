/**
 * Difficulty Scorer
 * 
 * PHASE A1 — MULTI-MODEL ORCHESTRATION
 * 
 * Scores task difficulty (0-1) to inform model selection:
 * - 0.0-0.3: Simple (can use fast/cheap models)
 * - 0.3-0.6: Moderate (balanced models)
 * - 0.6-0.8: Complex (high-quality models)
 * - 0.8-1.0: Very complex (max quality models)
 */

import { IntelligenceMode } from './intelligence-modes'
import type { RouterOutput } from './router'
import { getOpenAIClient } from '@/lib/openai'

export interface DifficultyFactors {
  mode: IntelligenceMode
  domain: string
  intentLength: number
  requiresReasoning: boolean
  requiresMultimodal: boolean
  requiresCode: boolean
  requiresResearch: boolean
  requiresPlanning: boolean
  historicalComplexity?: number // From past similar tasks
}

export interface DifficultyScore {
  score: number // 0-1
  factors: {
    base: number
    mode: number
    domain: number
    complexity: number
    historical?: number
  }
  reasoning: string
}

/**
 * Score task difficulty
 */
export async function scoreDifficulty(
  intentText: string,
  routerOutput: RouterOutput,
  options?: {
    historicalComplexity?: number
    requiresMultimodal?: boolean
    requiresCode?: boolean
  }
): Promise<DifficultyScore> {
  const factors: DifficultyFactors = {
    mode: routerOutput.mode,
    domain: routerOutput.domain,
    intentLength: intentText.length,
    requiresReasoning: detectReasoning(intentText),
    requiresMultimodal: options?.requiresMultimodal || false,
    requiresCode: options?.requiresCode || false,
    requiresResearch: detectResearch(intentText),
    requiresPlanning: routerOutput.mode === 'PREPARE' || detectPlanning(intentText),
    historicalComplexity: options?.historicalComplexity,
  }

  // Base score from mode
  let baseScore = 0.3
  if (factors.mode === 'THINK') {
    baseScore = 0.2
  } else if (factors.mode === 'PREPARE') {
    baseScore = 0.4
  } else if (factors.mode === 'EXECUTE') {
    baseScore = 0.5
  }

  // Mode complexity adjustment
  let modeScore = baseScore
  if (factors.requiresReasoning) {
    modeScore += 0.2
  }
  if (factors.requiresPlanning) {
    modeScore += 0.15
  }

  // Domain complexity
  let domainScore = 0.0
  const complexDomains = ['research', 'academic', 'legal', 'financial', 'medical']
  if (complexDomains.includes(factors.domain)) {
    domainScore = 0.3
  } else if (factors.domain === 'sales' || factors.domain === 'admin') {
    domainScore = 0.1
  }

  // Task complexity
  let complexityScore = 0.0
  if (factors.requiresCode) {
    complexityScore += 0.2
  }
  if (factors.requiresMultimodal) {
    complexityScore += 0.15
  }
  if (factors.requiresResearch) {
    complexityScore += 0.1
  }
  if (factors.intentLength > 500) {
    complexityScore += 0.1
  } else if (factors.intentLength > 1000) {
    complexityScore += 0.2
  }

  // Historical complexity (if available)
  const historicalScore = factors.historicalComplexity ? factors.historicalComplexity * 0.1 : 0

  // Combine scores
  const totalScore = Math.min(1.0, modeScore + domainScore + complexityScore + historicalScore)

  // Determine reasoning
  const reasoning = generateReasoning(factors, {
    base: baseScore,
    mode: modeScore,
    domain: domainScore,
    complexity: complexityScore,
    historical: historicalScore,
  })

  return {
    score: totalScore,
    factors: {
      base: baseScore,
      mode: modeScore,
      domain: domainScore,
      complexity: complexityScore,
      historical: historicalScore,
    },
    reasoning,
  }
}

/**
 * Detect if task requires reasoning
 */
function detectReasoning(intentText: string): boolean {
  const reasoningKeywords = [
    'why',
    'explain',
    'analyze',
    'compare',
    'evaluate',
    'reason',
    'logic',
    'proof',
    'theorem',
    'derive',
  ]

  const lower = intentText.toLowerCase()
  return reasoningKeywords.some(keyword => lower.includes(keyword))
}

/**
 * Detect if task requires research
 */
function detectResearch(intentText: string): boolean {
  const researchKeywords = [
    'research',
    'find',
    'search',
    'look up',
    'investigate',
    'discover',
    'explore',
    'what is',
    'who is',
    'when did',
  ]

  const lower = intentText.toLowerCase()
  return researchKeywords.some(keyword => lower.includes(keyword))
}

/**
 * Detect if task requires planning
 */
function detectPlanning(intentText: string): boolean {
  const planningKeywords = [
    'plan',
    'strategy',
    'steps',
    'roadmap',
    'timeline',
    'schedule',
    'organize',
    'break down',
  ]

  const lower = intentText.toLowerCase()
  return planningKeywords.some(keyword => lower.includes(keyword))
}

/**
 * Generate reasoning explanation
 */
function generateReasoning(
  factors: DifficultyFactors,
  scores: {
    base: number
    mode: number
    domain: number
    complexity: number
    historical?: number
  }
): string {
  const parts: string[] = []

  if (factors.mode === 'EXECUTE') {
    parts.push('Execution mode requires reliability')
  }

  if (factors.requiresReasoning) {
    parts.push('Requires deep reasoning')
  }

  if (factors.requiresCode) {
    parts.push('Requires code execution')
  }

  if (factors.requiresMultimodal) {
    parts.push('Requires multimodal understanding')
  }

  if (factors.domain === 'research' || factors.domain === 'academic') {
    parts.push('Complex domain (research/academic)')
  }

  if (factors.intentLength > 1000) {
    parts.push('Long-form task')
  }

  if (parts.length === 0) {
    return 'Simple task'
  }

  return parts.join(', ')
}

/**
 * Get historical complexity for similar tasks
 */
export async function getHistoricalComplexity(
  userId: string,
  domain: string,
  intentPattern: string
): Promise<number | undefined> {
  // TODO: Query execution history for similar tasks
  // For now, return undefined
  return undefined
}
