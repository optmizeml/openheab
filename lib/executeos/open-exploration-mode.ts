/**
 * Open Exploration Mode
 * 
 * PHASE B: Exploration Parity (Manus++)
 * 
 * No completion contracts
 * No follow-through
 * No execution
 * Just exploration, synthesis, discovery
 */

import { performExploration, ExplorationResult } from './exploration-engine'
import { webSearch } from './capabilities/web-search'
import { getOpenAIClient } from '@/lib/openai'

export interface OpenExplorationRequest {
  query: string
  depth: 'shallow' | 'medium' | 'deep'
  maxSources?: number
  allowHypothesis?: boolean
  noCompletionContract?: boolean // Don't create outcome contracts
}

export interface OpenExplorationResponse {
  findings: ExplorationResult
  hypothesis?: string
  confidence: number
  uncertainties: string[]
  nextQueries?: string[] // Suggested follow-up queries
  noFollowThrough: boolean // Explicitly no follow-through
}

/**
 * Open Exploration Mode
 * 
 * Pure exploration without execution or completion contracts
 */
export async function openExploration(
  request: OpenExplorationRequest
): Promise<OpenExplorationResponse> {
  const config = {
    maxSources: request.maxSources || 10,
    requireCitations: true,
    allowHypothesis: request.allowHypothesis !== false,
    depth: request.depth,
    synthesis: true,
  }

  // Perform initial exploration
  const exploration = await performExploration({
    query: request.query,
    config,
  })

  // Generate hypothesis if allowed
  let hypothesis: string | undefined
  if (request.allowHypothesis && request.depth !== 'shallow') {
    hypothesis = await generateHypothesis(request.query, exploration)
  }

  // Identify uncertainties
  const uncertainties = exploration.uncertainties

  // Generate next queries for deeper exploration
  const nextQueries = await generateNextQueries(request.query, exploration)

  // Calculate confidence
  const confidence = calculateExplorationConfidence(exploration, request.depth)

  return {
    findings: exploration,
    hypothesis,
    confidence,
    uncertainties,
    nextQueries,
    noFollowThrough: true, // Explicitly no follow-through
  }
}

/**
 * Generate hypothesis from exploration
 */
async function generateHypothesis(
  query: string,
  exploration: ExplorationResult
): Promise<string> {
  const openai = getOpenAIClient()

  const prompt = `Based on these findings about "${query}", generate a testable hypothesis:

Findings:
${exploration.findings.map((f, i) => `${i + 1}. ${f.content}`).join('\n')}

Generate a hypothesis that could be tested or explored further.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a research hypothesis generator. Create testable hypotheses based on findings.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.7,
      max_tokens: 200,
    })

    return response.choices[0]?.message?.content || ''
  } catch (error) {
    console.warn('Hypothesis generation failed:', error)
    return ''
  }
}

/**
 * Generate next queries for deeper exploration
 */
async function generateNextQueries(
  originalQuery: string,
  exploration: ExplorationResult
): Promise<string[]> {
  const openai = getOpenAIClient()

  const prompt = `Based on this exploration of "${originalQuery}", suggest 3-5 follow-up queries for deeper exploration:

Current findings:
${exploration.synthesis}

Suggest queries that would:
1. Fill gaps in knowledge
2. Explore related topics
3. Test hypotheses
4. Verify claims`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a research query generator. Suggest follow-up queries for deeper exploration.' },
        { role: 'user', content: prompt },
      ],
      temperature: 0.8,
      max_tokens: 300,
    })

    const content = response.choices[0]?.message?.content || ''
    // Extract queries (numbered list or bullet points)
    const queries = content
      .split('\n')
      .map(line => line.replace(/^\d+\.\s*/, '').replace(/^[-•]\s*/, '').trim())
      .filter(line => line.length > 10 && line.length < 200)
      .slice(0, 5)

    return queries
  } catch (error) {
    console.warn('Next query generation failed:', error)
    return []
  }
}

/**
 * Calculate exploration confidence
 */
function calculateExplorationConfidence(
  exploration: ExplorationResult,
  depth: 'shallow' | 'medium' | 'deep'
): number {
  let confidence = 0.5 // Base confidence

  // More sources = higher confidence
  confidence += Math.min(0.2, exploration.findings.length / 20)

  // High certainty findings boost confidence
  const highCertaintyCount = exploration.findings.filter(f => f.certainty === 'high').length
  confidence += Math.min(0.2, highCertaintyCount / 10)

  // Depth affects confidence
  if (depth === 'deep') {
    confidence += 0.1
  }

  // Uncertainties reduce confidence
  confidence -= Math.min(0.2, exploration.uncertainties.length / 5)

  return Math.max(0, Math.min(1, confidence))
}
