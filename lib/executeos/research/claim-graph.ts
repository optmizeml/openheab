/**
 * Claim Graph
 * 
 * PHASE 19 — WEB RESEARCH AGENT (MANUS++ WITH TRUST)
 * 
 * Claim graph: each claim linked to sources
 * - Contradiction detection
 * - Uncertainty labeling
 * - Recency and source scoring
 */

import { Claim, ResearchSource, Contradiction } from './agent'

export interface ClaimGraph {
  nodes: ClaimNode[]
  edges: ClaimEdge[]
  sources: Map<string, ResearchSource>
}

export interface ClaimNode {
  id: string
  claim: Claim
  sourceIds: string[]
  supportingClaims: string[] // IDs of claims that support this
  contradictingClaims: string[] // IDs of claims that contradict this
}

export interface ClaimEdge {
  from: string
  to: string
  type: 'supports' | 'contradicts' | 'related'
  strength: number // 0-1
}

/**
 * Build empty claim graph
 */
export function buildClaimGraph(): ClaimGraph {
  return {
    nodes: [],
    edges: [],
    sources: new Map(),
  }
}

/**
 * Add claim to graph (PHASE 2: Enhanced with async LLM detection)
 */
export async function addClaimToGraph(
  graph: ClaimGraph,
  claim: Claim,
  source: ResearchSource
): Promise<ClaimGraph> {
  // Add source if not exists
  if (!graph.sources.has(source.id)) {
    graph.sources.set(source.id, source)
  }

  // Check if claim already exists
  const existingNode = graph.nodes.find(n => n.claim.id === claim.id)
  if (existingNode) {
    // Update existing node
    if (!existingNode.sourceIds.includes(source.id)) {
      existingNode.sourceIds.push(source.id)
    }
    return graph
  }

  // Create new node
  const node: ClaimNode = {
    id: claim.id,
    claim,
    sourceIds: [source.id],
    supportingClaims: [],
    contradictingClaims: [],
  }

  graph.nodes.push(node)

  // Check for relationships with existing claims (PHASE 2: Async LLM-based detection)
  for (const existingNode of graph.nodes) {
    if (existingNode.id === claim.id) {
      continue
    }

    try {
      const relationship = await detectClaimRelationship(claim, existingNode.claim)
      if (relationship.type === 'supports') {
        node.supportingClaims.push(existingNode.id)
        existingNode.supportingClaims.push(claim.id)
        graph.edges.push({
          from: claim.id,
          to: existingNode.id,
          type: 'supports',
          strength: relationship.strength,
        })
      } else if (relationship.type === 'contradicts') {
        node.contradictingClaims.push(existingNode.id)
        existingNode.contradictingClaims.push(claim.id)
        graph.edges.push({
          from: claim.id,
          to: existingNode.id,
          type: 'contradicts',
          strength: relationship.strength,
        })
      } else if (relationship.type === 'related') {
        graph.edges.push({
          from: claim.id,
          to: existingNode.id,
          type: 'related',
          strength: relationship.strength,
        })
      }
    } catch (error) {
      // Fallback to heuristic if LLM fails
      const relationship = detectClaimRelationshipHeuristic(claim, existingNode.claim)
      if (relationship.type === 'supports') {
        node.supportingClaims.push(existingNode.id)
        existingNode.supportingClaims.push(claim.id)
        graph.edges.push({
          from: claim.id,
          to: existingNode.id,
          type: 'supports',
          strength: relationship.strength,
        })
      } else if (relationship.type === 'contradicts') {
        node.contradictingClaims.push(existingNode.id)
        existingNode.contradictingClaims.push(claim.id)
        graph.edges.push({
          from: claim.id,
          to: existingNode.id,
          type: 'contradicts',
          strength: relationship.strength,
        })
      }
    }
  }

  return graph
}

/**
 * Synchronous version for backward compatibility
 */
export function addClaimToGraphSync(
  graph: ClaimGraph,
  claim: Claim,
  source: ResearchSource
): ClaimGraph {
  // Add source if not exists
  if (!graph.sources.has(source.id)) {
    graph.sources.set(source.id, source)
  }

  // Check if claim already exists
  const existingNode = graph.nodes.find(n => n.claim.id === claim.id)
  if (existingNode) {
    // Update existing node
    if (!existingNode.sourceIds.includes(source.id)) {
      existingNode.sourceIds.push(source.id)
    }
    return graph
  }

  // Create new node
  const node: ClaimNode = {
    id: claim.id,
    claim,
    sourceIds: [source.id],
    supportingClaims: [],
    contradictingClaims: [],
  }

  graph.nodes.push(node)

  // Use heuristic detection for synchronous version
  for (const existingNode of graph.nodes) {
    if (existingNode.id === claim.id) {
      continue
    }

    const relationship = detectClaimRelationshipHeuristic(claim, existingNode.claim)
    if (relationship.type === 'supports') {
      node.supportingClaims.push(existingNode.id)
      existingNode.supportingClaims.push(claim.id)
      graph.edges.push({
        from: claim.id,
        to: existingNode.id,
        type: 'supports',
        strength: relationship.strength,
      })
    } else if (relationship.type === 'contradicts') {
      node.contradictingClaims.push(existingNode.id)
      existingNode.contradictingClaims.push(claim.id)
      graph.edges.push({
        from: claim.id,
        to: existingNode.id,
        type: 'contradicts',
        strength: relationship.strength,
      })
    } else if (relationship.type === 'related') {
      graph.edges.push({
        from: claim.id,
        to: existingNode.id,
        type: 'related',
        strength: relationship.strength,
      })
    }
  }

  return graph
}

/**
 * Detect relationship between two claims (PHASE 2: Enhanced with LLM)
 */
async function detectClaimRelationship(
  claim1: Claim,
  claim2: Claim
): Promise<{ type: 'supports' | 'contradicts' | 'related' | 'none'; strength: number }> {
  // PHASE 2: Use LLM for better contradiction detection
  const { getOpenAIClient } = await import('@/lib/openai')
  const openai = getOpenAIClient()

  const prompt = `Analyze the relationship between these two claims:

Claim 1: "${claim1.text}"
Claim 2: "${claim2.text}"

Determine if they:
1. CONTRADICT each other (directly oppose or conflict)
2. SUPPORT each other (provide evidence for the same conclusion)
3. Are RELATED (discuss similar topics but neither supports nor contradicts)
4. Are UNRELATED (discuss different topics)

Return JSON:
{
  "relationship": "contradicts" | "supports" | "related" | "none",
  "strength": 0.0-1.0,
  "reasoning": "brief explanation"
}`

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0.3,
    })

    const result = JSON.parse(response.choices[0]?.message?.content || '{}')
    
    return {
      type: result.relationship || 'none',
      strength: result.strength || 0.5,
    }
  } catch (error) {
    console.warn('LLM-based claim relationship detection failed, falling back to heuristics:', error)
    
    // Fallback to heuristic detection
    return detectClaimRelationshipHeuristic(claim1, claim2)
  }
}

/**
 * Heuristic fallback for claim relationship detection
 */
function detectClaimRelationshipHeuristic(
  claim1: Claim,
  claim2: Claim
): { type: 'supports' | 'contradicts' | 'related' | 'none'; strength: number } {
  const text1 = claim1.text.toLowerCase()
  const text2 = claim2.text.toLowerCase()

  // Check for contradictions (opposite keywords)
  const contradictionKeywords = [
    ['yes', 'no'],
    ['true', 'false'],
    ['increases', 'decreases'],
    ['increase', 'decrease'],
    ['higher', 'lower'],
    ['more', 'less'],
    ['supports', 'opposes'],
  ]

  for (const [word1, word2] of contradictionKeywords) {
    if (
      (text1.includes(word1) && text2.includes(word2)) ||
      (text1.includes(word2) && text2.includes(word1))
    ) {
      return { type: 'contradicts', strength: 0.8 }
    }
  }

  // Check for support (similar keywords)
  const words1 = text1.split(/\s+/)
  const words2 = text2.split(/\s+/)
  const commonWords = words1.filter(w => words2.includes(w) && w.length > 3)
  const similarity = commonWords.length / Math.max(words1.length, words2.length)

  if (similarity > 0.3) {
    return { type: 'supports', strength: similarity }
  }

  if (similarity > 0.1) {
    return { type: 'related', strength: similarity }
  }

  return { type: 'none', strength: 0 }
}

/**
 * Detect contradictions in claim graph
 */
export async function detectContradictions(
  graph: ClaimGraph,
  claims: Claim[]
): Promise<Contradiction[]> {
  const contradictions: Contradiction[] = []

  // Find all contradict edges
  const contradictEdges = graph.edges.filter(e => e.type === 'contradicts')

  for (const edge of contradictEdges) {
    const claim1 = claims.find(c => c.id === edge.from)
    const claim2 = claims.find(c => c.id === edge.to)

    if (claim1 && claim2) {
      const severity = determineContradictionSeverity(claim1, claim2, edge.strength)

      contradictions.push({
        id: `contradiction_${edge.from}_${edge.to}`,
        claim1Id: claim1.id,
        claim2Id: claim2.id,
        claim1: claim1.text,
        claim2: claim2.text,
        severity,
        explanation: `Claim "${claim1.text.substring(0, 50)}..." contradicts "${claim2.text.substring(0, 50)}..."`,
        detectedAt: new Date().toISOString(),
      })
    }
  }

  return contradictions
}

/**
 * Determine contradiction severity
 */
function determineContradictionSeverity(
  claim1: Claim,
  claim2: Claim,
  strength: number
): 'low' | 'medium' | 'high' {
  // High severity: both claims have high confidence
  if (claim1.confidence > 0.8 && claim2.confidence > 0.8 && strength > 0.7) {
    return 'high'
  }

  // Medium severity: one high confidence, or medium strength
  if (
    (claim1.confidence > 0.7 || claim2.confidence > 0.7) &&
    strength > 0.5
  ) {
    return 'medium'
  }

  return 'low'
}

/**
 * Score source reliability
 */
export function scoreSource(source: ResearchSource): number {
  let score = 0.5 // Base score

  // Domain reputation (would use actual domain reputation service)
  const reputableDomains = [
    'edu',
    'gov',
    'org',
    'wikipedia.org',
    'nature.com',
    'science.org',
  ]
  if (source.domain) {
    const domainLower = source.domain.toLowerCase()
    if (reputableDomains.some(d => domainLower.includes(d))) {
      score += 0.2
    }
  }

  // Author presence
  if (source.author) {
    score += 0.1
  }

  // Content quality (length, structure)
  if (source.content && source.content.length > 500) {
    score += 0.1
  }

  // Recency (already scored separately, but affects reliability)
  if (source.recencyScore && source.recencyScore > 0.7) {
    score += 0.1
  }

  return Math.min(1, score)
}

/**
 * Get claims by source
 */
export function getClaimsBySource(graph: ClaimGraph, sourceId: string): Claim[] {
  return graph.nodes
    .filter(n => n.sourceIds.includes(sourceId))
    .map(n => n.claim)
}

/**
 * Get supporting claims
 */
export function getSupportingClaims(graph: ClaimGraph, claimId: string): Claim[] {
  const node = graph.nodes.find(n => n.id === claimId)
  if (!node) {
    return []
  }

  return graph.nodes
    .filter(n => node.supportingClaims.includes(n.id))
    .map(n => n.claim)
}

/**
 * Get contradicting claims
 */
export function getContradictingClaims(graph: ClaimGraph, claimId: string): Claim[] {
  const node = graph.nodes.find(n => n.id === claimId)
  if (!node) {
    return []
  }

  return graph.nodes
    .filter(n => node.contradictingClaims.includes(n.id))
    .map(n => n.claim)
}
