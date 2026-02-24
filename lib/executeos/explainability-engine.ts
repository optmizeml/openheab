/**
 * PHASE F: Explainability (Optional, Trust-Building)
 * 
 * Explainability Drawer (collapsed by default):
 * - Shows why a decision was made
 * - Shows alternatives considered
 * - Shows risks avoided
 * - Shows uncertainty remaining
 * 
 * No jargon. Human language only.
 */

import { getOpenAIClient } from '@/lib/openai'
import type { RouterOutput } from './router'
import type { ExecutionPlan } from './planner'

export interface ExplainabilityData {
  decision: string
  reasoning: string
  alternatives: Array<{
    option: string
    whyNot: string
  }>
  risksAvoided: string[]
  uncertainty: string[]
  confidence: number
}

/**
 * Generate explainability data for a decision
 */
export async function generateExplainability(
  routerOutput: RouterOutput,
  plan?: ExecutionPlan,
  context?: {
    message: string
    userId?: string
  }
): Promise<ExplainabilityData> {
  const openai = getOpenAIClient()

  const prompt = `Explain this decision in plain human language:

Decision: ${routerOutput.mode} mode for "${context?.message || 'task'}"
Domain: ${routerOutput.domain}
Actionability: ${routerOutput.actionability}
Confidence: ${routerOutput.confidence.mode}
${plan ? `Plan: ${plan.steps.map(s => s.description).join(', ')}` : ''}

Explain:
1. Why this decision was made (plain language, no jargon)
2. What alternatives were considered and why they weren't chosen
3. What risks were avoided
4. What uncertainty remains

Return JSON:
{
  "decision": "clear explanation of the decision",
  "reasoning": "why this decision was made",
  "alternatives": [
    {
      "option": "alternative option",
      "whyNot": "why this wasn't chosen"
    }
  ],
  "risksAvoided": ["risk1", "risk2"],
  "uncertainty": ["uncertainty1", "uncertainty2"],
  "confidence": 0.0-1.0
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an explainability generator. Use plain human language, no jargon. Be honest about uncertainty.',
        },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')

    return {
      decision: result.decision || `Chose ${routerOutput.mode} mode`,
      reasoning: result.reasoning || routerOutput.reasoning.mode || 'Based on task analysis',
      alternatives: result.alternatives || [],
      risksAvoided: result.risksAvoided || [],
      uncertainty: result.uncertainty || [],
      confidence: result.confidence || routerOutput.confidence.mode,
    }
  } catch (error) {
    console.warn('Explainability generation failed:', error)
    return {
      decision: `Chose ${routerOutput.mode} mode`,
      reasoning: routerOutput.reasoning.mode || 'Based on task analysis',
      alternatives: [],
      risksAvoided: [],
      uncertainty: [],
      confidence: routerOutput.confidence.mode,
    }
  }
}

/**
 * Format explainability data for display
 */
export function formatExplainability(data: ExplainabilityData): string {
  let formatted = `## Why This Decision?\n\n`
  formatted += `${data.reasoning}\n\n`

  if (data.alternatives.length > 0) {
    formatted += `## Alternatives Considered\n\n`
    data.alternatives.forEach((alt, i) => {
      formatted += `${i + 1}. **${alt.option}**\n`
      formatted += `   - Why not: ${alt.whyNot}\n\n`
    })
  }

  if (data.risksAvoided.length > 0) {
    formatted += `## Risks Avoided\n\n`
    data.risksAvoided.forEach((risk, i) => {
      formatted += `${i + 1}. ${risk}\n`
    })
    formatted += `\n`
  }

  if (data.uncertainty.length > 0) {
    formatted += `## Uncertainty\n\n`
    formatted += `I'm not 100% certain about:\n\n`
    data.uncertainty.forEach((uncertainty, i) => {
      formatted += `${i + 1}. ${uncertainty}\n`
    })
    formatted += `\n`
  }

  formatted += `**Confidence:** ${(data.confidence * 100).toFixed(0)}%`

  return formatted
}
