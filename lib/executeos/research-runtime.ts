/**
 * Research Runtime - PHASE 2
 * 
 * Implements deep research loops: clarify → search → synthesize → verify → revise
 * Maintains claim graph with source triangulation and contradiction detection
 * Produces Research Brief with citations and proof bundle
 */

import { getOpenAIClient } from '@/lib/openai'
import { webSearch } from './capabilities/web-search'
import { buildClaimGraph, addClaimToGraph, ClaimGraph, ClaimNode } from './research/claim-graph'
import type { Claim, ResearchSource, Contradiction } from './research/agent'

export interface ResearchQuery {
  id: string
  userId: string
  originalQuery: string
  currentQuery: string
  iteration: number
  maxIterations: number
  minSourcesPerClaim: number // Minimum sources needed to support a claim (default: 2)
  createdAt: string
}

export interface ResearchIteration {
  iteration: number
  query: string
  sources: ResearchSource[]
  claims: Claim[]
  synthesis: string
  uncertainties: UncertaintyLabel[]
  contradictions: Contradiction[]
  needsRevision: boolean
  revisionReason?: string
}

export interface UncertaintyLabel {
  claim: string
  level: 'low' | 'medium' | 'high'
  reason: string
  whatWeKnow: string[]
  whatWeDontKnow: string[]
}

export interface ResearchBrief {
  query: string
  summary: string
  keyFindings: Array<{
    claim: string
    confidence: number
    sources: string[]
    citations: string[]
  }>
  contradictions: Contradiction[]
  uncertainties: UncertaintyLabel[]
  citations: string[]
  proofBundle: {
    researchId: string
    iterations: number
    totalSources: number
    totalClaims: number
    claimGraph: ClaimGraph
    timestamp: string
  }
}

/**
 * Execute research runtime with iterative refinement
 */
export async function executeResearchRuntime(
  query: string,
  userId: string,
  options?: {
    maxIterations?: number
    minSourcesPerClaim?: number
    maxSourcesPerIteration?: number
  }
): Promise<ResearchBrief> {
  const researchId = `research_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const maxIterations = options?.maxIterations || 5
  const minSourcesPerClaim = options?.minSourcesPerClaim || 2
  const maxSourcesPerIteration = options?.maxSourcesPerIteration || 10

  const researchQuery: ResearchQuery = {
    id: researchId,
    userId,
    originalQuery: query,
    currentQuery: query,
    iteration: 0,
    maxIterations,
    minSourcesPerClaim,
    createdAt: new Date().toISOString(),
  }

  let claimGraph = buildClaimGraph()
  const allSources: ResearchSource[] = []
  const allClaims: Claim[] = []
  const iterations: ResearchIteration[] = []

  // Research loop: clarify → search → synthesize → verify → revise
  for (let i = 0; i < maxIterations; i++) {
    researchQuery.iteration = i + 1
    researchQuery.currentQuery = await clarifyQuery(researchQuery, allClaims, claimGraph)

    // Search
    const sources = await searchForQuery(researchQuery.currentQuery, maxSourcesPerIteration)
    allSources.push(...sources)

    // Extract claims from sources
    const claims = await extractClaimsFromSources(sources, researchQuery.currentQuery)
    allClaims.push(...claims)

    // Add claims to graph with sources (PHASE 2: Async LLM-based detection)
    // Process claims in parallel for better performance
    const claimPromises = claims.map(async (claim) => {
      const source = sources.find(s => s.id === claim.sourceId)
      if (source) {
        return { claim, source }
      }
      return null
    })
    
    const claimSourcePairs = (await Promise.all(claimPromises)).filter(Boolean) as Array<{ claim: Claim; source: ResearchSource }>
    
    // Add claims sequentially to maintain graph consistency
    for (const { claim, source } of claimSourcePairs) {
      claimGraph = await addClaimToGraph(claimGraph, claim, source)
    }

    // Synthesize
    const synthesis = await synthesizeClaims(claimGraph, researchQuery.currentQuery)

    // Verify (check source triangulation)
    const verification = await verifyClaims(claimGraph, minSourcesPerClaim)

    // Detect contradictions
    const contradictions = await detectContradictions(claimGraph)

    // Identify uncertainties
    const uncertainties = await identifyUncertainties(claimGraph, verification)

    // Check if revision needed
    const needsRevision = shouldRevise(
      verification,
      contradictions,
      uncertainties,
      researchQuery.iteration,
      maxIterations
    )

    const iteration: ResearchIteration = {
      iteration: i + 1,
      query: researchQuery.currentQuery,
      sources,
      claims,
      synthesis,
      uncertainties,
      contradictions,
      needsRevision,
      revisionReason: needsRevision ? determineRevisionReason(verification, contradictions, uncertainties) : undefined,
    }

    iterations.push(iteration)

    // If no revision needed and we have sufficient evidence, break
    if (!needsRevision && verification.allClaimsVerified) {
      break
    }

    // If max iterations reached, break
    if (i === maxIterations - 1) {
      break
    }
  }

  // Generate final Research Brief
  const brief = await generateResearchBrief(
    researchQuery,
    claimGraph,
    allSources,
    allClaims,
    iterations,
    researchId
  )

  return brief
}

/**
 * Clarify query based on current understanding
 */
async function clarifyQuery(
  query: ResearchQuery,
  existingClaims: Claim[],
  claimGraph: ClaimGraph
): Promise<string> {
  if (query.iteration === 1) {
    return query.originalQuery
  }

  // Refine query based on gaps in knowledge
  const openai = getOpenAIClient()

  const gaps = identifyKnowledgeGaps(existingClaims, claimGraph)
  const contradictions = claimGraph.edges.filter(e => e.type === 'contradicts')

  const prompt = `Based on this research query and what we've learned so far, refine the search query to fill knowledge gaps and resolve contradictions.

Original query: ${query.originalQuery}
Current iteration: ${query.iteration}

Knowledge gaps identified:
${gaps.map(g => `- ${g}`).join('\n')}

${contradictions.length > 0 ? `Contradictions found: ${contradictions.length}` : ''}

Generate a refined search query that:
1. Addresses the knowledge gaps
2. Seeks additional sources for claims with insufficient support
3. Attempts to resolve contradictions

Return only the refined query, no explanation.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.7,
      max_tokens: 200,
    })

    return response.choices[0]?.message?.content?.trim() || query.currentQuery
  } catch (error) {
    console.warn('Query clarification failed:', error)
    return query.currentQuery
  }
}

/**
 * Search for query
 */
async function searchForQuery(query: string, maxResults: number): Promise<ResearchSource[]> {
  try {
    const searchResult = await webSearch.execute(
      {
        userId: 'research-user',
        runId: `research_${Date.now()}`,
      } as any,
      {
        query,
        recency: 'y', // Default to last year
      }
    )

    return searchResult.results.map((result: any, index: number) => ({
      id: `source_${Date.now()}_${index}`,
      url: result.url,
      title: result.title,
      snippet: result.snippet,
      publishedDate: result.publishedDate,
      domain: new URL(result.url).hostname,
      recencyScore: calculateRecencyScore(result.publishedDate),
      sourceScore: 0.5, // Will be calculated later
    }))
  } catch (error) {
    console.warn('Web search failed:', error)
    return []
  }
}

/**
 * Extract claims from sources
 */
async function extractClaimsFromSources(
  sources: ResearchSource[],
  query: string
): Promise<Claim[]> {
  const openai = getOpenAIClient()
  const claims: Claim[] = []

  for (const source of sources) {
    try {
      const prompt = `Extract factual claims from this source that are relevant to the query: "${query}"

Source:
Title: ${source.title}
Content: ${source.snippet}
URL: ${source.url}

Extract claims as JSON array. Each claim should have:
- id: unique identifier
- text: the claim statement
- confidence: 0-1 based on source quality
- sourceId: "${source.id}"

Return JSON only: { "claims": [...] }`

      const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.3,
      })

      const result = JSON.parse(response.choices[0]?.message?.content || '{}')
      const extractedClaims = result.claims || []

      for (const claimData of extractedClaims) {
        claims.push({
          id: claimData.id || `claim_${Date.now()}_${Math.random().toString(36).substring(7)}`,
          text: claimData.text || '',
          confidence: claimData.confidence || 0.5,
          sourceId: source.id,
          extractedAt: new Date().toISOString(),
        } as any) // Claim type may have different structure
      }
    } catch (error) {
      console.warn(`Failed to extract claims from source ${source.id}:`, error)
    }
  }

  return claims
}

/**
 * Synthesize claims into coherent summary
 */
async function synthesizeClaims(claimGraph: ClaimGraph, query: string): Promise<string> {
  const openai = getOpenAIClient()

  // Get top claims (by source count and confidence)
  const topClaims = claimGraph.nodes
    .sort((a, b) => {
      const aScore = a.sourceIds.length * (a.claim.confidence || 0.5)
      const bScore = b.sourceIds.length * (b.claim.confidence || 0.5)
      return bScore - aScore
    })
    .slice(0, 10)
    .map(n => n.claim.text)

  const prompt = `Synthesize these claims into a coherent summary answering: "${query}"

Claims:
${topClaims.map((c, i) => `${i + 1}. ${c}`).join('\n')}

Provide a clear, well-structured summary that:
1. Directly answers the query
2. Integrates multiple claims where they support each other
3. Notes areas of uncertainty or contradiction
4. Cites sources where relevant

Keep it concise but comprehensive.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.7,
      max_tokens: 1000,
    })

    return response.choices[0]?.message?.content || 'Unable to synthesize claims.'
  } catch (error) {
    console.warn('Synthesis failed:', error)
    return 'Unable to synthesize claims.'
  }
}

/**
 * Verify claims (check source triangulation)
 */
async function verifyClaims(
  claimGraph: ClaimGraph,
  minSourcesPerClaim: number
): Promise<{
  allClaimsVerified: boolean
  unverifiedClaims: ClaimNode[]
  verificationDetails: Map<string, { sourceCount: number; verified: boolean }>
}> {
  const verificationDetails = new Map<string, { sourceCount: number; verified: boolean }>()
  const unverifiedClaims: ClaimNode[] = []

  for (const node of claimGraph.nodes) {
    const sourceCount = node.sourceIds.length
    const verified = sourceCount >= minSourcesPerClaim

    verificationDetails.set(node.id, {
      sourceCount,
      verified,
    })

    if (!verified) {
      unverifiedClaims.push(node)
    }
  }

  return {
    allClaimsVerified: unverifiedClaims.length === 0,
    unverifiedClaims,
    verificationDetails,
  }
}

/**
 * Detect contradictions in claim graph
 */
async function detectContradictions(claimGraph: ClaimGraph): Promise<Contradiction[]> {
  const contradictions: Contradiction[] = []

  // Check contradiction edges
  for (const edge of claimGraph.edges) {
    if (edge.type === 'contradicts') {
      const claim1 = claimGraph.nodes.find(n => n.id === edge.from)
      const claim2 = claimGraph.nodes.find(n => n.id === edge.to)

      if (claim1 && claim2) {
        contradictions.push({
          id: `contradiction_${Date.now()}_${Math.random().toString(36).substring(7)}`,
          claim1Id: claim1.claim.id,
          claim2Id: claim2.claim.id,
          claim1: claim1.claim.text,
          claim2: claim2.claim.text,
          explanation: `${claim1.claim.text} contradicts ${claim2.claim.text}. Sources: ${claim1.sourceIds[0] || 'unknown'} vs ${claim2.sourceIds[0] || 'unknown'}`,
          severity: edge.strength > 0.7 ? 'high' : 'medium',
          detectedAt: new Date().toISOString(),
        })
      }
    }
  }

  return contradictions
}

/**
 * Identify uncertainties
 */
async function identifyUncertainties(
  claimGraph: ClaimGraph,
  verification: Awaited<ReturnType<typeof verifyClaims>>
): Promise<UncertaintyLabel[]> {
  const uncertainties: UncertaintyLabel[] = []

  // High uncertainty for unverified claims
  for (const node of verification.unverifiedClaims) {
    uncertainties.push({
      claim: node.claim.text,
      level: 'high',
      reason: `Only ${node.sourceIds.length} source(s) found. Need at least 2 sources for verification.`,
      whatWeKnow: [node.claim.text],
      whatWeDontKnow: ['Additional sources needed for verification'],
    })
  }

  // Medium uncertainty for claims with contradictions
  const contradictedClaims = new Set<string>()
  for (const edge of claimGraph.edges) {
    if (edge.type === 'contradicts') {
      contradictedClaims.add(edge.from)
      contradictedClaims.add(edge.to)
    }
  }

  for (const claimId of contradictedClaims) {
    const node = claimGraph.nodes.find(n => n.id === claimId)
    if (node) {
      uncertainties.push({
        claim: node.claim.text,
        level: 'medium',
        reason: 'Contradicting evidence found from other sources',
        whatWeKnow: [node.claim.text],
        whatWeDontKnow: ['Which claim is correct'],
      })
    }
  }

  return uncertainties
}

/**
 * Determine if revision is needed
 */
function shouldRevise(
  verification: Awaited<ReturnType<typeof verifyClaims>>,
  contradictions: Contradiction[],
  uncertainties: UncertaintyLabel[],
  currentIteration: number,
  maxIterations: number
): boolean {
  // Always revise if we have unverified claims and iterations left
  if (!verification.allClaimsVerified && currentIteration < maxIterations) {
    return true
  }

  // Revise if high-severity contradictions and iterations left
  const highSeverityContradictions = contradictions.filter(c => c.severity === 'high')
  if (highSeverityContradictions.length > 0 && currentIteration < maxIterations) {
    return true
  }

  // Revise if high uncertainty and iterations left
  const highUncertainties = uncertainties.filter(u => u.level === 'high')
  if (highUncertainties.length > 2 && currentIteration < maxIterations) {
    return true
  }

  return false
}

/**
 * Determine revision reason
 */
function determineRevisionReason(
  verification: Awaited<ReturnType<typeof verifyClaims>>,
  contradictions: Contradiction[],
  uncertainties: UncertaintyLabel[]
): string {
  if (!verification.allClaimsVerified) {
    return `Need more sources to verify ${verification.unverifiedClaims.length} claim(s)`
  }

  if (contradictions.length > 0) {
    return `Found ${contradictions.length} contradiction(s) that need resolution`
  }

  if (uncertainties.length > 0) {
    return `High uncertainty in ${uncertainties.length} area(s)`
  }

  return 'Additional research needed'
}

/**
 * Identify knowledge gaps
 */
function identifyKnowledgeGaps(claims: Claim[], claimGraph: ClaimGraph): string[] {
  const gaps: string[] = []

  // Check for claims with low source count
  for (const node of claimGraph.nodes) {
    if (node.sourceIds.length < 2) {
      gaps.push(`Need more sources for: "${node.claim.text.substring(0, 100)}..."`)
    }
  }

  return gaps
}

/**
 * Calculate recency score
 */
function calculateRecencyScore(publishedDate?: string): number {
  if (!publishedDate) {
    return 0.5 // Unknown recency
  }

  const published = new Date(publishedDate)
  const now = new Date()
  const daysAgo = (now.getTime() - published.getTime()) / (1000 * 60 * 60 * 24)

  if (daysAgo < 7) return 1.0 // Last week
  if (daysAgo < 30) return 0.8 // Last month
  if (daysAgo < 90) return 0.6 // Last 3 months
  if (daysAgo < 365) return 0.4 // Last year
  return 0.2 // Older
}

/**
 * Generate Research Brief
 */
async function generateResearchBrief(
  query: ResearchQuery,
  claimGraph: ClaimGraph,
  sources: ResearchSource[],
  claims: Claim[],
  iterations: ResearchIteration[],
  researchId: string
): Promise<ResearchBrief> {
  // Get key findings (top claims by source count and confidence)
  const keyFindings = claimGraph.nodes
    .sort((a, b) => {
      const aScore = a.sourceIds.length * (a.claim.confidence || 0.5)
      const bScore = b.sourceIds.length * (b.claim.confidence || 0.5)
      return bScore - aScore
    })
    .slice(0, 10)
    .map(node => {
      const sourceUrls = node.sourceIds
        .map(id => {
          const source = sources.find(s => s.id === id)
          return source?.url
        })
        .filter(Boolean) as string[]

      return {
        claim: node.claim.text,
        confidence: (node.sourceIds.length / 5) * (node.claim.confidence || 0.5), // Normalize confidence
        sources: node.sourceIds,
        citations: sourceUrls,
      }
    })

  // Get all citations
  const citations = Array.from(new Set(sources.map(s => s.url)))

  // Get final synthesis
  const finalSynthesis = iterations[iterations.length - 1]?.synthesis || 'Research completed.'

  // Get contradictions and uncertainties from last iteration
  const finalContradictions = iterations[iterations.length - 1]?.contradictions || []
  const finalUncertainties = iterations[iterations.length - 1]?.uncertainties || []

  return {
    query: query.originalQuery,
    summary: finalSynthesis,
    keyFindings,
    contradictions: finalContradictions,
    uncertainties: finalUncertainties,
    citations,
    proofBundle: {
      researchId,
      iterations: iterations.length,
      totalSources: sources.length,
      totalClaims: claims.length,
      claimGraph,
      timestamp: new Date().toISOString(),
    },
  }
}
