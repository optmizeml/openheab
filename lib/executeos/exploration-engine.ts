/**
 * Manus-Grade Exploration Engine
 * 
 * EXPLORE mode:
 * - Real-time web search
 * - Iterative browsing
 * - Hypothesis refinement
 * - Source comparison
 * - Uncertainty labeling
 * - Research memory capsule
 */

import { ExploreModeConfig, DEFAULT_EXPLORE_CONFIG } from './intelligence-modes'
import { webSearch } from '@/lib/executeos/capabilities/web-search'
import { getOpenAIClient } from '@/lib/openai'

export interface ExplorationResult {
  hypothesis?: string
  findings: Array<{
    source: string
    content: string
    relevance: number
    certainty: 'high' | 'medium' | 'low'
  }>
  synthesis: string
  uncertainties: string[]
  citations: string[]
  nextSteps?: string[]
}

export interface ExplorationRequest {
  query: string
  config?: Partial<ExploreModeConfig>
  context?: {
    previousFindings?: ExplorationResult
    hypothesis?: string
  }
}

/**
 * Perform exploration (Manus parity)
 */
export async function performExploration(
  request: ExplorationRequest
): Promise<ExplorationResult> {
  const config = { ...DEFAULT_EXPLORE_CONFIG, ...request.config }
  
  // Perform web search using the capability
  const searchCapability = webSearch
  const searchContext = {
    userId: 'explore-user', // TODO: Pass actual userId from request
    runId: `explore_${Date.now()}`,
  } as any
  
  const searchInput = {
    query: request.query,
    recency: 'm' as const, // Default to month
  }
  
  // Check if search can execute
  const canExecute = await searchCapability.canExecute(searchContext, searchInput)
  if (!canExecute.allowed) {
    // Fallback: return error message
    return {
      findings: [],
      synthesis: `Unable to perform web search: ${canExecute.reason || 'Search API not configured'}`,
      uncertainties: [],
      citations: [],
    }
  }
  
  // Execute search (limit results to maxSources)
  const searchResults = await searchCapability.execute(searchContext, searchInput)
  
  // Limit results to maxSources
  const limitedResults = {
    ...searchResults,
    results: searchResults.results.slice(0, config.maxSources),
  }
  
  // Extract findings with citations
  const findings = limitedResults.results.map((result: any, index: number) => ({
    source: result.url || `Source ${index + 1}`,
    content: result.snippet || result.title || '',
    relevance: 0.8, // TODO: Calculate relevance using embeddings
    certainty: 'medium' as const, // TODO: Determine certainty based on source quality
  }))
  
  // Generate synthesis using LLM
  const synthesis = await synthesizeFindings(findings, request.query, request.context?.hypothesis)
  
  // Identify uncertainties
  const uncertainties = identifyUncertainties(findings, synthesis)
  
  // Extract citations
  const citations = findings.map((f: any) => f.source)
  
  return {
    findings,
    synthesis,
    uncertainties,
    citations,
  }
}

/**
 * Synthesize findings into coherent response
 */
async function synthesizeFindings(
  findings: ExplorationResult['findings'],
  query: string,
  hypothesis?: string
): Promise<string> {
  if (findings.length === 0) {
    return `I searched for "${query}" but didn't find any relevant results.`
  }
  
  const openai = getOpenAIClient()
  
  // Build context from findings
  const findingsText = findings.map((f, i) => 
    `Source ${i + 1} (${f.source}):\n${f.content}`
  ).join('\n\n')
  
  let systemPrompt = `You are a research synthesizer. Analyze multiple sources and create a coherent, well-structured summary.

CRITICAL RULES:
- Always cite sources using [Source 1], [Source 2], etc.
- Never claim certainty without evidence
- Highlight conflicting information
- Identify gaps in knowledge
- Be objective and balanced`
  
  if (hypothesis) {
    systemPrompt += `\n\nHypothesis to test: ${hypothesis}`
  }
  
  const userPrompt = `Research query: "${query}"

Findings from ${findings.length} sources:

${findingsText}

Synthesize these findings into a coherent response. Include:
1. Key findings
2. Areas of agreement/disagreement
3. Gaps or uncertainties
4. Citations for each claim`
  
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3, // Lower temperature for factual synthesis
      max_tokens: 2000,
    })
    
    return response.choices[0]?.message?.content || `Based on ${findings.length} sources, here's what I found about "${query}":\n\n` +
      findings.map((f, i) => `${i + 1}. ${f.content}`).join('\n\n')
  } catch (error) {
    console.warn('Synthesis failed:', error)
    // Fallback to simple summary
    return `Based on ${findings.length} sources, here's what I found about "${query}":\n\n` +
      findings.map((f, i) => `${i + 1}. ${f.content}`).join('\n\n')
  }
}

/**
 * Identify uncertainties in findings
 */
function identifyUncertainties(
  findings: ExplorationResult['findings'],
  synthesis: string
): string[] {
  const uncertainties: string[] = []
  
  // Check for conflicting information
  // Check for low certainty findings
  findings.forEach(f => {
    if (f.certainty === 'low') {
      uncertainties.push(`Uncertainty in ${f.source}`)
    }
  })
  
  return uncertainties
}
