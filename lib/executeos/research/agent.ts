/**
 * Web Research Agent
 * 
 * PHASE 19 — WEB RESEARCH AGENT (MANUS++ WITH TRUST)
 * 
 * Multi-hop research:
 * - search -> open -> extract -> refine -> repeat
 * - claim graph: each claim linked to sources
 * - contradiction detection + uncertainty labeling
 * - recency and source scoring
 */

import { getOpenAIClient } from '@/lib/openai'
import { createClient } from '@/lib/supabase/server'
import { buildClaimGraph, addClaimToGraph, detectContradictions, scoreSource } from './claim-graph'
import { analyzeFactualClaims, checkContradictions, formatResponseWithTruth } from '../truth-layer'

export interface ResearchQuery {
  id: string
  userId: string
  query: string
  maxHops?: number
  maxSources?: number
  minRecency?: number // days
  createdAt: string
}

export interface ResearchSource {
  id: string
  url: string
  title?: string
  snippet?: string
  content?: string
  publishedDate?: string
  author?: string
  domain?: string
  recencyScore?: number // 0-1, higher = more recent
  sourceScore?: number // 0-1, higher = more reliable
  extractedClaims?: Claim[]
}

export interface Claim {
  id: string
  text: string
  sourceId: string
  sourceUrl: string
  confidence: number // 0-1
  uncertainty?: string
  extractedAt: string
}

export interface ResearchResult {
  query: ResearchQuery
  sources: ResearchSource[]
  claims: Claim[]
  claimGraph: any // ClaimGraph structure
  contradictions: Contradiction[]
  summary: string
  confidence: number // 0-1
  createdAt: string
}

export interface Contradiction {
  id: string
  claim1Id: string
  claim2Id: string
  claim1: string
  claim2: string
  severity: 'low' | 'medium' | 'high'
  explanation: string
  detectedAt: string
}

/**
 * Execute multi-hop research
 */
export async function executeResearch(
  query: string,
  userId: string,
  options?: {
    maxHops?: number
    maxSources?: number
    minRecency?: number
  }
): Promise<ResearchResult> {
  const queryId = `research_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const researchQuery: ResearchQuery = {
    id: queryId,
    userId,
    query,
    maxHops: options?.maxHops || 3,
    maxSources: options?.maxSources || 10,
    minRecency: options?.minRecency,
    createdAt: new Date().toISOString(),
  }

  const sources: ResearchSource[] = []
  const claims: Claim[] = []
  let claimGraph = buildClaimGraph()

  // Step 1: Initial search
  const initialSources = await searchWeb(query, researchQuery.maxSources || 10)
  sources.push(...initialSources)

  // Step 2: Multi-hop research
  let currentHop = 0
  while (currentHop < (researchQuery.maxHops || 3)) {
    // Extract claims from current sources
    for (const source of sources) {
      if (!source.extractedClaims) {
        source.extractedClaims = await extractClaims(source, query)
        claims.push(...source.extractedClaims)

        // Add claims to graph
        for (const claim of source.extractedClaims) {
          claimGraph = await addClaimToGraph(claimGraph, claim, source)
        }
      }
    }

    // Check if we have enough information
    if (claims.length >= (researchQuery.maxSources || 10) * 2) {
      break
    }

    // Refine query and search for more sources
    const refinedQuery = await refineQuery(query, claims, currentHop)
    const newSources = await searchWeb(refinedQuery, 5)
    
    // Add new sources (avoid duplicates)
    for (const newSource of newSources) {
      if (!sources.some(s => s.url === newSource.url)) {
        sources.push(newSource)
      }
    }

    currentHop++
  }

  // Step 3: Score sources
  for (const source of sources) {
    source.recencyScore = calculateRecencyScore(source.publishedDate)
    source.sourceScore = scoreSource(source)
  }

  // Step 4: Detect contradictions
  const contradictions = await detectContradictions(claimGraph, claims)

  // Step 5: Generate summary
  const summary = await generateResearchSummary(query, claims, sources, contradictions)

  // Step 6: Calculate overall confidence
  const confidence = calculateConfidence(claims, sources, contradictions)

  // Store research result
  const result: ResearchResult = {
    query: researchQuery,
    sources,
    claims,
    claimGraph,
    contradictions,
    summary,
    confidence,
    createdAt: new Date().toISOString(),
  }

  await storeResearchResult(result)

  return result
}

/**
 * Search web (would use actual search API in production)
 */
async function searchWeb(query: string, maxResults: number): Promise<ResearchSource[]> {
  // In production, would use:
  // - SerpAPI
  // - Google Custom Search
  // - Bing Search API
  // - etc.

  // For now, simulate search results
  const openai = getOpenAIClient()

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a web search expert. Generate realistic search results for queries.',
        },
        {
          role: 'user',
          content: `Generate ${maxResults} search results for: "${query}". Return JSON array with: url, title, snippet, publishedDate, author, domain.`,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.5,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    const searchResults = result.results || []

    return searchResults.map((r: any, index: number) => ({
      id: `source_${Date.now()}_${index}`,
      url: r.url || `https://example.com/result-${index}`,
      title: r.title || `Result ${index + 1}`,
      snippet: r.snippet || r.description,
      publishedDate: r.publishedDate || r.published_date,
      author: r.author,
      domain: r.domain || new URL(r.url || 'https://example.com').hostname,
    }))
  } catch (error) {
    console.warn('Web search failed:', error)
    return []
  }
}

/**
 * Extract claims from source
 */
async function extractClaims(source: ResearchSource, query: string): Promise<Claim[]> {
  const openai = getOpenAIClient()

  const content = source.content || source.snippet || ''
  if (!content) {
    return []
  }

  const prompt = `Extract factual claims from this source related to: "${query}"

Source: ${source.title || source.url}
Content: ${content.substring(0, 2000)}

For each claim, identify:
1. The claim text
2. Confidence level (0-1)
3. Any uncertainty

Return JSON array of claims.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a claim extraction expert. Extract clear, factual claims from sources.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    const extractedClaims = result.claims || []

    return extractedClaims.map((c: any, index: number) => ({
      id: `claim_${source.id}_${index}`,
      text: c.text || c.claim || '',
      sourceId: source.id,
      sourceUrl: source.url,
      confidence: c.confidence || 0.7,
      uncertainty: c.uncertainty,
      extractedAt: new Date().toISOString(),
    }))
  } catch (error) {
    console.warn('Claim extraction failed:', error)
    return []
  }
}

/**
 * Refine query based on current claims
 */
async function refineQuery(
  originalQuery: string,
  claims: Claim[],
  hop: number
): Promise<string> {
  const openai = getOpenAIClient()

  const claimTexts = claims.slice(0, 5).map(c => c.text).join('\n')

  const prompt = `Refine this research query based on what we've learned so far.

Original query: "${originalQuery}"

Claims found so far:
${claimTexts}

Generate a refined query that will help find more specific or complementary information. This is hop ${hop + 1} of research.`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a research query refinement expert. Generate focused, specific queries.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.5,
    })

    return response.choices[0]?.message?.content || originalQuery
  } catch (error) {
    console.warn('Query refinement failed:', error)
    return originalQuery
  }
}

/**
 * Calculate recency score
 */
function calculateRecencyScore(publishedDate?: string): number {
  if (!publishedDate) {
    return 0.5 // Unknown recency, neutral score
  }

  const published = new Date(publishedDate)
  const now = new Date()
  const daysAgo = (now.getTime() - published.getTime()) / (1000 * 60 * 60 * 24)

  // Score: 1.0 for today, 0.0 for 365+ days ago
  if (daysAgo < 0) {
    return 1.0 // Future date, treat as recent
  }
  if (daysAgo > 365) {
    return 0.0
  }

  return Math.max(0, 1 - daysAgo / 365)
}

/**
 * Generate research summary
 */
async function generateResearchSummary(
  query: string,
  claims: Claim[],
  sources: ResearchSource[],
  contradictions: Contradiction[]
): Promise<string> {
  const openai = getOpenAIClient()

  const claimTexts = claims.map(c => `- ${c.text} (confidence: ${c.confidence.toFixed(2)})`).join('\n')
  const sourceTexts = sources.map(s => `- ${s.title || s.url} (${s.domain})`).join('\n')
  const contradictionTexts = contradictions.length > 0
    ? `\n\nContradictions found:\n${contradictions.map(c => `- ${c.explanation}`).join('\n')}`
    : ''

  const prompt = `Summarize this research:

Query: "${query}"

Claims found (${claims.length}):
${claimTexts}

Sources (${sources.length}):
${sourceTexts}
${contradictionTexts}

Provide a concise summary that:
1. Answers the query
2. Highlights key findings
3. Notes any contradictions or uncertainties
4. Cites sources`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a research summarization expert. Create clear, cited summaries.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.5,
    })

    return response.choices[0]?.message?.content || ''
  } catch (error) {
    console.warn('Summary generation failed:', error)
    return ''
  }
}

/**
 * Calculate overall confidence
 */
function calculateConfidence(
  claims: Claim[],
  sources: ResearchSource[],
  contradictions: Contradiction[]
): number {
  if (claims.length === 0) {
    return 0
  }

  // Average claim confidence
  const avgClaimConfidence = claims.reduce((sum, c) => sum + c.confidence, 0) / claims.length

  // Source quality factor
  const avgSourceScore = sources.reduce((sum, s) => sum + (s.sourceScore || 0.5), 0) / sources.length

  // Contradiction penalty
  const contradictionPenalty = contradictions.length > 0 ? 0.2 : 0

  // Recency factor
  const avgRecency = sources.reduce((sum, s) => sum + (s.recencyScore || 0.5), 0) / sources.length

  const confidence = (avgClaimConfidence * 0.4 + avgSourceScore * 0.3 + avgRecency * 0.3) - contradictionPenalty

  return Math.max(0, Math.min(1, confidence))
}

/**
 * Store research result
 */
async function storeResearchResult(result: ResearchResult): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('research_sessions').insert({
      id: result.query.id,
      user_id: result.query.userId,
      query: result.query.query,
      summary: result.summary,
      confidence: result.confidence,
      claim_graph: JSON.stringify(result.claimGraph),
      created_at: result.createdAt,
    })

    // Store sources
    if (result.sources.length > 0) {
      await supabase.from('research_sources').insert(
        result.sources.map(s => ({
          id: s.id,
          session_id: result.query.id,
          url: s.url,
          title: s.title,
          snippet: s.snippet,
          content: s.content,
          published_date: s.publishedDate,
          author: s.author,
          domain: s.domain,
          recency_score: s.recencyScore,
          source_score: s.sourceScore,
        }))
      )
    }

    // Store claims
    if (result.claims.length > 0) {
      await supabase.from('research_claims').insert(
        result.claims.map(c => ({
          id: c.id,
          session_id: result.query.id,
          source_id: c.sourceId,
          text: c.text,
          confidence: c.confidence,
          uncertainty: c.uncertainty,
          extracted_at: c.extractedAt,
        }))
      )
    }

    // Store contradictions
    if (result.contradictions.length > 0) {
      await supabase.from('research_contradictions').insert(
        result.contradictions.map(c => ({
          id: c.id,
          session_id: result.query.id,
          claim1_id: c.claim1Id,
          claim2_id: c.claim2Id,
          severity: c.severity,
          explanation: c.explanation,
          detected_at: c.detectedAt,
        }))
      )
    }
  } catch (error) {
    console.warn('Failed to store research result:', error)
  }
}
