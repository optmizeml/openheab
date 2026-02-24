/**
 * Deep Think Mode
 * 
 * PHASE A: Cognitive Parity (ChatGPT++)
 * 
 * Pure reasoning mode with:
 * - Math proofs
 * - Abstract logic
 * - Long chains of thought
 * - Philosophical reasoning
 * - Technical explanations
 * - Zero execution references
 */

import { getOpenAIClient } from '@/lib/openai'
import { ThinkModeConfig } from './intelligence-modes'

export interface DeepThinkRequest {
  message: string
  reasoningDepth: 'shallow' | 'medium' | 'deep' | 'proof'
  domain?: 'math' | 'logic' | 'philosophy' | 'technical' | 'abstract' | 'general'
  chainOfThought: boolean
  config?: Partial<ThinkModeConfig>
}

export interface DeepThinkResponse {
  content: string
  reasoning: string[]
  conclusion: string
  confidence: number
  mode: 'reasoning' | 'proof' | 'explanation' | 'analysis'
}

/**
 * Deep Think Mode - Pure Cognition
 * 
 * No execution, no planning, no action verbs
 * Just pure reasoning and thought
 */
export async function deepThink(
  request: DeepThinkRequest
): Promise<DeepThinkResponse> {
  const openai = getOpenAIClient()
  
  // Build system prompt based on reasoning depth
  let systemPrompt = `You are a pure reasoning engine. Your job is to think deeply, reason logically, and provide comprehensive analysis.

CRITICAL RULES:
- NO execution language ("I will", "I'll send", "going to")
- NO planning steps or action verbs
- NO references to sending, scheduling, or doing
- ONLY pure cognition: reasoning, analysis, explanation, proof
- Think step-by-step when reasoningDepth is "deep" or "proof"
- Provide mathematical proofs when domain is "math" and reasoningDepth is "proof"
- Use abstract logic when domain is "logic"
- Explore philosophical implications when domain is "philosophy"
- Provide technical depth when domain is "technical"

Mode: ${request.reasoningDepth}
Domain: ${request.domain || 'general'}
Chain of Thought: ${request.chainOfThought ? 'Yes' : 'No'}`

  if (request.reasoningDepth === 'proof') {
    systemPrompt += `\n\nYou are proving a mathematical or logical statement. Show all steps clearly.`
  }

  if (request.domain === 'math') {
    systemPrompt += `\n\nYou are solving a mathematical problem. Show your work step-by-step.`
  }

  if (request.domain === 'philosophy') {
    systemPrompt += `\n\nYou are exploring philosophical concepts. Consider multiple perspectives.`
  }

  // Build user prompt with chain-of-thought if requested
  let userPrompt = request.message
  if (request.chainOfThought && request.reasoningDepth !== 'shallow') {
    userPrompt += `\n\nThink step-by-step. Show your reasoning process.`
  }

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ],
    temperature: request.config?.temperature || 0.7,
    max_tokens: request.config?.maxTokens || 4000,
  })

  const content = response.choices[0]?.message?.content || ''
  
  // Extract reasoning steps if chain-of-thought
  const reasoning: string[] = []
  if (request.chainOfThought) {
    // Try to extract numbered steps or bullet points
    const stepMatches = content.match(/(?:^|\n)(?:\d+\.|\*|\-)\s+(.+?)(?=\n(?:\d+\.|\*|\-)|$)/g)
    if (stepMatches) {
      reasoning.push(...stepMatches.map(m => m.replace(/^(?:\d+\.|\*|\-)\s+/, '').trim()))
    } else {
      // Fallback: split by paragraphs
      reasoning.push(...content.split('\n\n').filter(p => p.trim().length > 0))
    }
  }

  // Extract conclusion (last paragraph or sentence)
  const conclusion = content.split('\n\n').pop() || content.split('.').pop() || content

  // Determine mode
  let mode: 'reasoning' | 'proof' | 'explanation' | 'analysis' = 'reasoning'
  if (request.reasoningDepth === 'proof' || content.includes('Proof:') || content.includes('QED')) {
    mode = 'proof'
  } else if (content.includes('Explanation:') || content.includes('explains')) {
    mode = 'explanation'
  } else if (content.includes('Analysis:') || content.includes('analyzing')) {
    mode = 'analysis'
  }

  // Calculate confidence (heuristic)
  const confidence = Math.min(1, 
    0.5 + // Base confidence
    (request.reasoningDepth === 'proof' ? 0.2 : 0) +
    (content.length > 500 ? 0.2 : 0) +
    (reasoning.length > 0 ? 0.1 : 0)
  )

  return {
    content,
    reasoning,
    conclusion,
    confidence,
    mode,
  }
}
