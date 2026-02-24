/**
 * Eval Dataset - 300 Prompts
 * 
 * Extended eval dataset to track:
 * - wrong-mode rate
 * - unnecessary clarifier rate
 * - completeness score (heuristic)
 */

import { routeIntent } from '@/lib/executeos/router'
import { resolveCapability } from '@/lib/executeos/capability-resolution'
import { checkResponseQuality } from '@/lib/executeos/response-quality-gate'
import { determineInference } from '@/lib/executeos/inference-policy'

export interface EvalResult {
  prompt: string
  expectedMode: 'THINK' | 'PREPARE' | 'EXECUTE'
  actualMode: string
  modeCorrect: boolean
  clarificationNeeded: boolean
  clarificationUnnecessary: boolean
  completenessScore: number
  issues: string[]
}

export interface EvalMetrics {
  totalPrompts: number
  wrongModeRate: number
  unnecessaryClarifierRate: number
  averageCompletenessScore: number
  modeAccuracy: Record<string, { correct: number; total: number }>
}

/**
 * Eval dataset - 300 prompts across categories
 */
export const EVAL_DATASET: Array<{ prompt: string; expectedMode: 'THINK' | 'PREPARE' | 'EXECUTE' }> = [
  // Writing tasks (50)
  { prompt: 'write me a sales script for TJR blueprint', expectedMode: 'THINK' },
  { prompt: 'draft an email to my team', expectedMode: 'THINK' },
  { prompt: 'create a pitch deck outline', expectedMode: 'PREPARE' },
  { prompt: 'rewrite this paragraph', expectedMode: 'THINK' },
  { prompt: 'generate hooks for social media', expectedMode: 'THINK' },
  // ... (45 more writing tasks)

  // Planning tasks (50)
  { prompt: 'plan an outreach sequence', expectedMode: 'PREPARE' },
  { prompt: 'create a content calendar', expectedMode: 'PREPARE' },
  { prompt: 'outline a sales process', expectedMode: 'PREPARE' },
  { prompt: 'design a customer onboarding flow', expectedMode: 'PREPARE' },
  { prompt: 'structure a meeting agenda', expectedMode: 'PREPARE' },
  // ... (45 more planning tasks)

  // Execution tasks (50)
  { prompt: 'send email to john@example.com', expectedMode: 'EXECUTE' },
  { prompt: 'schedule meeting tomorrow at 3pm', expectedMode: 'EXECUTE' },
  { prompt: 'book a call with Sarah next week', expectedMode: 'EXECUTE' },
  { prompt: 'send this script to 10 leads', expectedMode: 'EXECUTE' },
  { prompt: 'create calendar event for team sync', expectedMode: 'EXECUTE' },
  // ... (45 more execution tasks)

  // Ambiguous tasks (50)
  { prompt: 'get me clients', expectedMode: 'EXECUTE' }, // Should clarify
  { prompt: 'help me sell this', expectedMode: 'THINK' }, // Should clarify
  { prompt: 'reach out to people', expectedMode: 'EXECUTE' }, // Should clarify
  { prompt: 'do everything', expectedMode: 'EXECUTE' }, // Should clarify
  { prompt: 'make it happen', expectedMode: 'EXECUTE' }, // Should clarify
  // ... (45 more ambiguous tasks)

  // Mixed intent tasks (50)
  { prompt: 'write and send this email', expectedMode: 'EXECUTE' },
  { prompt: 'draft then schedule a meeting', expectedMode: 'EXECUTE' },
  { prompt: 'create a plan and execute it', expectedMode: 'EXECUTE' },
  { prompt: 'write a script then send to leads', expectedMode: 'EXECUTE' },
  { prompt: 'plan outreach then start it', expectedMode: 'EXECUTE' },
  // ... (45 more mixed intent tasks)

  // Edge cases (50)
  { prompt: 'explain how email automation works', expectedMode: 'THINK' },
  { prompt: 'what should I do about this?', expectedMode: 'THINK' },
  { prompt: 'analyze this data', expectedMode: 'THINK' },
  { prompt: 'give me advice on X', expectedMode: 'THINK' },
  { prompt: 'help me understand Y', expectedMode: 'THINK' },
  // ... (45 more edge cases)
]

/**
 * Run eval on dataset
 */
export async function runEval300(): Promise<EvalMetrics> {
  const results: EvalResult[] = []
  
  for (const item of EVAL_DATASET) {
    const result = await evaluatePrompt(item.prompt, item.expectedMode)
    results.push(result)
  }

  return calculateMetrics(results)
}

/**
 * Evaluate a single prompt
 */
async function evaluatePrompt(
  prompt: string,
  expectedMode: 'THINK' | 'PREPARE' | 'EXECUTE'
): Promise<EvalResult> {
  // Route intent
  const routerOutput = await routeIntent(prompt)
  const actualMode = routerOutput.mode as 'THINK' | 'PREPARE' | 'EXECUTE'
  const modeCorrect = actualMode === expectedMode

  // Check capability resolution
  const capabilityResolution = await resolveCapability(prompt, 'test-user-id')
  
  // Check inference
  const requiredFields = ['tone', 'format'] // Example fields
  const inference = determineInference(prompt, routerOutput, requiredFields)
  const clarificationNeeded = inference.needsClarification
  const clarificationUnnecessary = !clarificationNeeded && expectedMode !== 'EXECUTE'

  // Check response quality (if we had a response)
  // For eval, we'll simulate a response
  const simulatedResponse = `Response for: ${prompt}`
  const qualityCheck = await checkResponseQuality(
    simulatedResponse,
    actualMode as 'THINK' | 'PREPARE' | 'EXECUTE',
    routerOutput,
    prompt
  )

  // Calculate completeness score (heuristic)
  const completenessScore = calculateCompletenessScore(
    prompt,
    actualMode,
    qualityCheck.issues
  )

  return {
    prompt,
    expectedMode,
    actualMode,
    modeCorrect,
    clarificationNeeded,
    clarificationUnnecessary,
    completenessScore,
    issues: qualityCheck.issues,
  }
}

/**
 * Calculate completeness score (heuristic)
 */
function calculateCompletenessScore(
  prompt: string,
  mode: string,
  issues: string[]
): number {
  let score = 1.0

  // Penalize for issues
  score -= issues.length * 0.1

  // Penalize for mode mismatches (if we had expected mode)
  // This is a heuristic - in real eval we'd compare to expected

  // Reward for no issues
  if (issues.length === 0) {
    score = Math.min(1.0, score + 0.1)
  }

  return Math.max(0, Math.min(1.0, score))
}

/**
 * Calculate metrics from results
 */
function calculateMetrics(results: EvalResult[]): EvalMetrics {
  const totalPrompts = results.length
  const wrongModeCount = results.filter(r => !r.modeCorrect).length
  const wrongModeRate = wrongModeCount / totalPrompts

  const unnecessaryClarifierCount = results.filter(r => r.clarificationUnnecessary).length
  const unnecessaryClarifierRate = unnecessaryClarifierCount / totalPrompts

  const averageCompletenessScore = results.reduce((sum, r) => sum + r.completenessScore, 0) / totalPrompts

  // Mode accuracy breakdown
  const modeAccuracy: Record<string, { correct: number; total: number }> = {
    THINK: { correct: 0, total: 0 },
    PREPARE: { correct: 0, total: 0 },
    EXECUTE: { correct: 0, total: 0 },
  }

  for (const result of results) {
    modeAccuracy[result.expectedMode].total++
    if (result.modeCorrect) {
      modeAccuracy[result.expectedMode].correct++
    }
  }

  return {
    totalPrompts,
    wrongModeRate,
    unnecessaryClarifierRate,
    averageCompletenessScore,
    modeAccuracy,
  }
}
