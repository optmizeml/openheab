/**
 * Problem Discovery Engine
 * 
 * PHASE C — PROBLEM DISCOVERY ENGINE
 * 
 * Before solving, asks: "Is this actually the right problem?"
 * Detects vague goals, missing constraints, misaligned effort vs reward,
 * and offers alternative framings.
 * 
 * Must never block — only propose.
 */

import type { RouterOutput } from './router'
import { executeModelCall } from './model-executor'
import { selectModel } from './model-router'

export interface ProblemAnalysis {
  isVague: boolean
  hasMissingConstraints: boolean
  effortRewardMisaligned: boolean
  issues: string[]
  alternativeFramings: string[]
  suggestedGoals: string[]
  confidence: number // 0-1, confidence in the analysis
}

export interface ProblemDiscoveryResult {
  shouldProposeAlternative: boolean
  analysis: ProblemAnalysis
  proposalMessage?: string // Only if shouldProposeAlternative is true
}

/**
 * Analyze if the user's request represents the right problem to solve
 */
export async function analyzeProblem(
  message: string,
  routerOutput: RouterOutput,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = []
): Promise<ProblemAnalysis> {
  // Quick heuristic analysis first (fast path)
  const heuristicAnalysis = analyzeProblemHeuristics(message, routerOutput)
  
  // If high confidence in heuristics, use them
  if (heuristicAnalysis.confidence > 0.8) {
    return heuristicAnalysis
  }

  // Otherwise, use LLM for deeper analysis
  try {
    const llmAnalysis = await analyzeProblemLLM(message, routerOutput, conversationHistory)
    // Merge heuristic and LLM results
    return mergeProblemAnalyses(heuristicAnalysis, llmAnalysis)
  } catch (error) {
    console.warn('LLM problem analysis failed, using heuristics:', error)
    return heuristicAnalysis
  }
}

/**
 * Heuristic-based problem analysis (fast, no LLM)
 */
function analyzeProblemHeuristics(
  message: string,
  routerOutput: RouterOutput
): ProblemAnalysis {
  const lower = message.toLowerCase()
  const issues: string[] = []
  let isVague = false
  let hasMissingConstraints = false
  let effortRewardMisaligned = false

  // Vague goal detection
  const vaguePatterns = [
    /(?:make|do|create|build|fix|improve|optimize|better|good|nice)/i,
    /(?:something|anything|whatever|somehow|some way)/i,
    /(?:just|simply|easily|quickly).*(?:make|do|create)/i,
  ]
  
  const vagueMatches = vaguePatterns.reduce((count, pattern) => {
    return count + (lower.match(new RegExp(pattern, 'gi'))?.length || 0)
  }, 0)
  
  if (vagueMatches >= 2) {
    isVague = true
    issues.push('Goal is vague or lacks specificity')
  }

  // Missing constraints detection
  const constraintKeywords = [
    'budget', 'cost', 'time', 'deadline', 'deadline', 'due', 'limit',
    'constraint', 'requirement', 'must', 'cannot', 'should not',
    'preference', 'priority', 'important', 'critical',
  ]
  
  const hasConstraints = constraintKeywords.some(keyword => lower.includes(keyword))
  if (!hasConstraints && routerOutput.mode === 'EXECUTE') {
    hasMissingConstraints = true
    issues.push('Missing constraints or requirements (budget, time, preferences)')
  }

  // Effort vs reward misalignment detection
  const highEffortKeywords = [
    'complex', 'complicated', 'difficult', 'hard', 'challenging',
    'many', 'lots', 'all', 'everything', 'complete', 'full',
    'rewrite', 'rebuild', 'redesign', 'refactor',
  ]
  
  const lowValueKeywords = [
    'just', 'simple', 'quick', 'easy', 'small', 'minor', 'tiny',
    'test', 'trial', 'demo', 'example', 'sample',
  ]
  
  const hasHighEffort = highEffortKeywords.some(keyword => lower.includes(keyword))
  const hasLowValue = lowValueKeywords.some(keyword => lower.includes(keyword))
  
  if (hasHighEffort && hasLowValue) {
    effortRewardMisaligned = true
    issues.push('High effort requested for low-value outcome')
  }

  // Generate alternative framings (simple heuristics)
  const alternativeFramings: string[] = []
  const suggestedGoals: string[] = []

  if (isVague) {
    alternativeFramings.push('Could you be more specific about what you want to achieve?')
    suggestedGoals.push('Define a clear, measurable outcome')
  }

  if (hasMissingConstraints) {
    alternativeFramings.push('Consider adding constraints: budget, timeline, preferences, or requirements')
    suggestedGoals.push('Specify constraints and requirements upfront')
  }

  if (effortRewardMisaligned) {
    alternativeFramings.push('Consider if a simpler approach would achieve the same goal')
    suggestedGoals.push('Start with a minimal viable version')
  }

  return {
    isVague,
    hasMissingConstraints,
    effortRewardMisaligned,
    issues,
    alternativeFramings,
    suggestedGoals,
    confidence: 0.7, // Heuristic confidence
  }
}

/**
 * LLM-based problem analysis (deeper analysis)
 */
async function analyzeProblemLLM(
  message: string,
  routerOutput: RouterOutput,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<ProblemAnalysis> {
  const modelSelection = await selectModel({
    mode: 'THINK',
    domain: routerOutput.domain,
    difficultyScore: 0.6,
    budgetPolicy: 'moderate',
    userPreference: 'balanced',
  })

  const historyContext = conversationHistory.slice(-3).map(m => 
    `${m.role}: ${m.content}`
  ).join('\n')

  const prompt = `Analyze if the user's request represents the right problem to solve.

User message: "${message}"
Mode: ${routerOutput.mode}
Domain: ${routerOutput.domain}
${historyContext ? `Recent conversation:\n${historyContext}` : ''}

Evaluate:
1. Is the goal vague or lacks specificity?
2. Are there missing constraints (budget, time, preferences, requirements)?
3. Is the effort vs reward misaligned (high effort for low value)?

Return ONLY valid JSON:
{
  "isVague": boolean,
  "hasMissingConstraints": boolean,
  "effortRewardMisaligned": boolean,
  "issues": ["issue1", "issue2"],
  "alternativeFramings": ["framing1", "framing2"],
  "suggestedGoals": ["goal1", "goal2"],
  "confidence": 0.0-1.0
}`

  try {
    const result = await executeModelCall(modelSelection, {
      messages: [
        {
          role: 'system',
          content: 'You are a problem analysis system. Analyze if the user is solving the right problem. Be conservative - only flag real issues. Return only valid JSON.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      maxTokens: 300,
    })

    const content = result.content.trim()
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0])
      return {
        isVague: parsed.isVague || false,
        hasMissingConstraints: parsed.hasMissingConstraints || false,
        effortRewardMisaligned: parsed.effortRewardMisaligned || false,
        issues: parsed.issues || [],
        alternativeFramings: parsed.alternativeFramings || [],
        suggestedGoals: parsed.suggestedGoals || [],
        confidence: Math.max(0, Math.min(1, parsed.confidence || 0.5)),
      }
    }
  } catch (error) {
    console.warn('Failed to parse LLM problem analysis:', error)
  }

  // Fallback to neutral
  return {
    isVague: false,
    hasMissingConstraints: false,
    effortRewardMisaligned: false,
    issues: [],
    alternativeFramings: [],
    suggestedGoals: [],
    confidence: 0.5,
  }
}

/**
 * Merge heuristic and LLM problem analyses
 */
function mergeProblemAnalyses(
  heuristic: ProblemAnalysis,
  llm: ProblemAnalysis
): ProblemAnalysis {
  const heuristicWeight = heuristic.confidence
  const llmWeight = llm.confidence

  // Weighted average for boolean flags
  const isVague = heuristic.isVague || llm.isVague
  const hasMissingConstraints = heuristic.hasMissingConstraints || llm.hasMissingConstraints
  const effortRewardMisaligned = heuristic.effortRewardMisaligned || llm.effortRewardMisaligned

  // Combine issues and suggestions
  const issues = [...new Set([...heuristic.issues, ...llm.issues])]
  const alternativeFramings = [...new Set([...heuristic.alternativeFramings, ...llm.alternativeFramings])]
  const suggestedGoals = [...new Set([...heuristic.suggestedGoals, ...llm.suggestedGoals])]

  // Average confidence
  const confidence = (heuristic.confidence * heuristicWeight + llm.confidence * llmWeight) / (heuristicWeight + llmWeight)

  return {
    isVague,
    hasMissingConstraints,
    effortRewardMisaligned,
    issues,
    alternativeFramings,
    suggestedGoals,
    confidence: Math.max(0, Math.min(1, confidence)),
  }
}

/**
 * Discover if we should propose an alternative problem framing
 */
export async function discoverProblem(
  message: string,
  routerOutput: RouterOutput,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }> = []
): Promise<ProblemDiscoveryResult> {
  const analysis = await analyzeProblem(message, routerOutput, conversationHistory)

  // Only propose if we have high confidence and significant issues
  const shouldPropose = 
    analysis.confidence > 0.6 &&
    (analysis.isVague || analysis.hasMissingConstraints || analysis.effortRewardMisaligned) &&
    analysis.issues.length > 0

  let proposalMessage: string | undefined

  if (shouldPropose) {
    // Generate a gentle proposal message
    const issueCount = analysis.issues.length
    const primaryIssue = analysis.issues[0]
    
    if (analysis.alternativeFramings.length > 0) {
      proposalMessage = `Before we proceed, I want to make sure we're solving the right problem. ${primaryIssue}. ${analysis.alternativeFramings[0]}`
    } else if (analysis.suggestedGoals.length > 0) {
      proposalMessage = `Before we proceed, I want to make sure we're solving the right problem. ${primaryIssue}. ${analysis.suggestedGoals[0]}`
    } else {
      proposalMessage = `Before we proceed, I want to make sure we're solving the right problem. ${primaryIssue}. Would you like to refine the goal?`
    }
  }

  return {
    shouldProposeAlternative: shouldPropose,
    analysis,
    proposalMessage,
  }
}

/**
 * Format problem discovery proposal as a clarification question
 */
export function formatProblemDiscoveryProposal(
  discovery: ProblemDiscoveryResult
): {
  clarificationQuestion: string
  clarificationOptions: Array<{ label: string; value: string; explanation: string }>
} {
  if (!discovery.shouldProposeAlternative || !discovery.proposalMessage) {
    return {
      clarificationQuestion: '',
      clarificationOptions: [],
    }
  }

  const options: Array<{ label: string; value: string; explanation: string }> = [
    {
      label: 'Yes, let\'s refine the goal',
      value: 'refine_goal',
      explanation: 'I\'ll help you define a clearer, more specific goal',
    },
    {
      label: 'Proceed as is',
      value: 'proceed',
      explanation: 'Continue with the current goal',
    },
  ]

  // Add specific suggestions if available
  if (discovery.analysis.suggestedGoals.length > 0) {
    discovery.analysis.suggestedGoals.slice(0, 2).forEach((goal, idx) => {
      options.push({
        label: `Use: "${goal.substring(0, 50)}${goal.length > 50 ? '...' : ''}"`,
        value: `suggested_goal_${idx}`,
        explanation: goal,
      })
    })
  }

  return {
    clarificationQuestion: discovery.proposalMessage,
    clarificationOptions: options,
  }
}
