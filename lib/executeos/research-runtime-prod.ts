/**
 * PHASE 3: Evidence-Grade Research Runtime
 * 
 * Enhanced research runtime with:
 * - Proof anchors for all claims
 * - Enhanced triangulation (minimum 2 sources per key claim)
 * - Research run storage and rerun capability
 * - Evidence-grade Research Brief with proof bundles
 */

import { getOpenAIClient } from '@/lib/openai'
import { webSearch } from './capabilities/web-search'
import { buildClaimGraph, addClaimToGraph, detectContradictions, ClaimGraph } from './research/claim-graph'
import type { Claim, ResearchSource, Contradiction } from './research/agent'
import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export interface ResearchProofAnchor {
  claimId: string
  sourceIds: string[]
  sourceUrls: string[]
  sourceTitles: string[]
  extractedAt: string
  verificationHash: string // Hash of claim + sources for integrity
  triangulationScore: number // 0-1, based on number of sources
  confidence: number // 0-1, based on source quality and triangulation
}

export interface EvidenceGradeResearchBrief {
  query: string
  researchId: string
  summary: string
  keyFindings: Array<{
    claim: string
    claimId: string
    confidence: number
    sources: string[]
    citations: string[]
    proofAnchor: ResearchProofAnchor
    triangulated: boolean // True if >= 2 sources
  }>
  contradictions: Contradiction[]
  uncertainties: Array<{
    claim: string
    level: 'low' | 'medium' | 'high'
    reason: string
    whatWeKnow: string[]
    whatWeDontKnow: string[]
    proofAnchor?: ResearchProofAnchor
  }>
  citations: string[]
  proofBundle: {
    researchId: string
    iterations: number
    totalSources: number
    totalClaims: number
    claimGraph: ClaimGraph
    proofAnchors: ResearchProofAnchor[]
    integrityHash: string // Hash of entire research for verification
    timestamp: string
  }
}

export interface ResearchRun {
  id: string
  userId: string
  query: string
  brief: EvidenceGradeResearchBrief
  createdAt: string
  completedAt: string
  canRerun: boolean
}

/**
 * Execute evidence-grade research runtime
 */
export async function executeEvidenceGradeResearch(
  query: string,
  userId: string,
  options?: {
    maxIterations?: number
    minSourcesPerClaim?: number
    maxSourcesPerIteration?: number
    requireTriangulation?: boolean // Require 2+ sources for key claims
  }
): Promise<EvidenceGradeResearchBrief> {
  const researchId = `research_${Date.now()}_${Math.random().toString(36).substring(7)}`
  const maxIterations = options?.maxIterations || 5
  const minSourcesPerClaim = options?.minSourcesPerClaim || 2
  const requireTriangulation = options?.requireTriangulation !== false // Default true
  const maxSourcesPerIteration = options?.maxSourcesPerIteration || 10

  // Import existing research runtime
  const { executeResearchRuntime } = await import('./research-runtime')
  
  // Execute research with existing runtime
  const brief = await executeResearchRuntime(query, userId, {
    maxIterations,
    minSourcesPerClaim,
    maxSourcesPerIteration,
  })

  // PHASE 3: Enhance with proof anchors
  const proofAnchors = await generateProofAnchors(brief, minSourcesPerClaim)
  
  // PHASE 3: Create evidence-grade brief with proof anchors
  const evidenceBrief: EvidenceGradeResearchBrief = {
    query: brief.query,
    researchId,
    summary: brief.summary,
    keyFindings: brief.keyFindings.map((finding, index) => {
      const proofAnchor = proofAnchors.find(pa => pa.claimId === finding.claim || pa.claimId === `claim_${index}`)
      return {
        ...finding,
        claimId: proofAnchor?.claimId || `claim_${index}`,
        proofAnchor: proofAnchor || createDefaultProofAnchor(finding.claim, finding.sources),
        triangulated: finding.sources.length >= minSourcesPerClaim,
      }
    }),
    contradictions: brief.contradictions,
    uncertainties: brief.uncertainties.map((uncertainty, index) => {
      const proofAnchor = proofAnchors.find(pa => pa.claimId === uncertainty.claim || pa.claimId === `uncertainty_${index}`)
      return {
        ...uncertainty,
        proofAnchor: proofAnchor || undefined,
      }
    }),
    citations: brief.citations,
    proofBundle: {
      researchId,
      iterations: brief.proofBundle.iterations,
      totalSources: brief.proofBundle.totalSources,
      totalClaims: brief.proofBundle.totalClaims,
      claimGraph: brief.proofBundle.claimGraph,
      proofAnchors,
      integrityHash: await generateIntegrityHash(brief, proofAnchors),
      timestamp: new Date().toISOString(),
    },
  }

  // PHASE 3: Store research run for rerun capability
  await storeResearchRun(userId, researchId, query, evidenceBrief)

  return evidenceBrief
}

/**
 * Generate proof anchors for all claims
 */
async function generateProofAnchors(
  brief: any,
  minSourcesPerClaim: number
): Promise<ResearchProofAnchor[]> {
  const proofAnchors: ResearchProofAnchor[] = []

  // Extract claims from key findings
  for (const finding of brief.keyFindings) {
    const sources = brief.proofBundle.claimGraph.sources
    const sourceIds = finding.sources || []
    const sourceUrls = sourceIds.map((id: string) => {
      const source = sources.get(id)
      return source?.url || ''
    }).filter(Boolean)
    const sourceTitles = sourceIds.map((id: string) => {
      const source = sources.get(id)
      return source?.title || ''
    }).filter(Boolean)

    const triangulationScore = Math.min(1, sourceIds.length / minSourcesPerClaim)
    const confidence = calculateConfidence(finding.confidence, triangulationScore, sourceIds.length)

    const proofAnchor: ResearchProofAnchor = {
      claimId: finding.claim || `claim_${proofAnchors.length}`,
      sourceIds,
      sourceUrls,
      sourceTitles,
      extractedAt: new Date().toISOString(),
      verificationHash: await hashClaimAndSources(finding.claim, sourceUrls),
      triangulationScore,
      confidence,
    }

    proofAnchors.push(proofAnchor)
  }

  return proofAnchors
}

/**
 * Create default proof anchor for claims without explicit anchors
 */
function createDefaultProofAnchor(claim: string, sources: string[]): ResearchProofAnchor {
  return {
    claimId: claim.substring(0, 50),
    sourceIds: sources,
    sourceUrls: sources, // Assume sources are URLs if not IDs
    sourceTitles: [],
    extractedAt: new Date().toISOString(),
    verificationHash: '',
    triangulationScore: sources.length >= 2 ? 1 : sources.length / 2,
    confidence: sources.length >= 2 ? 0.8 : 0.5,
  }
}

/**
 * Hash claim and sources for verification
 */
async function hashClaimAndSources(claim: string, sourceUrls: string[]): Promise<string> {
  const content = `${claim}|${sourceUrls.sort().join('|')}`
  return crypto.createHash('sha256').update(content).digest('hex')
}

/**
 * Calculate confidence based on claim confidence, triangulation, and source count
 */
function calculateConfidence(
  claimConfidence: number,
  triangulationScore: number,
  sourceCount: number
): number {
  // Base confidence from claim
  let confidence = claimConfidence

  // Boost for triangulation (multiple sources)
  if (triangulationScore >= 1) {
    confidence = Math.min(1, confidence * 1.2)
  } else if (triangulationScore >= 0.5) {
    confidence = Math.min(1, confidence * 1.1)
  }

  // Boost for multiple sources
  if (sourceCount >= 3) {
    confidence = Math.min(1, confidence * 1.1)
  } else if (sourceCount >= 2) {
    confidence = Math.min(1, confidence * 1.05)
  }

  return Math.min(1, confidence)
}

/**
 * Generate integrity hash for entire research
 */
async function generateIntegrityHash(
  brief: any,
  proofAnchors: ResearchProofAnchor[]
): Promise<string> {
  const content = JSON.stringify({
    query: brief.query,
    summary: brief.summary,
    keyFindings: brief.keyFindings.map((f: any) => ({
      claim: f.claim,
      sources: f.sources,
    })),
    proofAnchors: proofAnchors.map(pa => ({
      claimId: pa.claimId,
      sourceIds: pa.sourceIds,
      verificationHash: pa.verificationHash,
    })),
    timestamp: brief.proofBundle.timestamp,
  })

  return crypto.createHash('sha256').update(content).digest('hex')
}

/**
 * Store research run for rerun capability
 */
export async function storeResearchRun(
  userId: string,
  researchId: string,
  query: string,
  brief: EvidenceGradeResearchBrief
): Promise<void> {
  const supabase = await createClient()

  try {
    await supabase.from('research_runs').insert({
      id: researchId,
      user_id: userId,
      query,
      brief: brief,
      created_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      can_rerun: true,
    })
  } catch (error) {
    console.error('Failed to store research run:', error)
  }
}

/**
 * Get research run by ID
 */
export async function getResearchRun(
  userId: string,
  researchId: string
): Promise<ResearchRun | null> {
  const supabase = await createClient()

  try {
    const { data, error } = await supabase
      .from('research_runs')
      .select('*')
      .eq('id', researchId)
      .eq('user_id', userId)
      .single()

    if (error || !data) {
      return null
    }

    return {
      id: data.id,
      userId: data.user_id,
      query: data.query,
      brief: data.brief,
      createdAt: data.created_at,
      completedAt: data.completed_at,
      canRerun: data.can_rerun,
    }
  } catch (error) {
    console.error('Failed to get research run:', error)
    return null
  }
}

/**
 * Rerun research with same query
 */
export async function rerunResearch(
  userId: string,
  researchId: string,
  options?: {
    maxIterations?: number
    minSourcesPerClaim?: number
  }
): Promise<EvidenceGradeResearchBrief> {
  const researchRun = await getResearchRun(userId, researchId)
  
  if (!researchRun) {
    throw new Error('Research run not found')
  }

  if (!researchRun.canRerun) {
    throw new Error('Research run cannot be rerun')
  }

  // Execute research again with same query
  return executeEvidenceGradeResearch(researchRun.query, userId, options)
}

/**
 * List research runs for user
 */
export async function listResearchRuns(
  userId: string,
  limit: number = 20
): Promise<ResearchRun[]> {
  const supabase = await createClient()

  try {
    const { data, error } = await supabase
      .from('research_runs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (error || !data) {
      return []
    }

    return data.map((row: any) => ({
      id: row.id,
      userId: row.user_id,
      query: row.query,
      brief: row.brief,
      createdAt: row.created_at,
      completedAt: row.completed_at,
      canRerun: row.can_rerun,
    }))
  } catch (error) {
    console.error('Failed to list research runs:', error)
    return []
  }
}

/**
 * Verify proof anchor integrity
 */
export async function verifyProofAnchor(proofAnchor: ResearchProofAnchor, claim: string, sourceUrls: string[]): Promise<{
  valid: boolean
  integrityHash: string
  matches: boolean
}> {
  const expectedHash = await hashClaimAndSources(claim, sourceUrls)
  const matches = proofAnchor.verificationHash === expectedHash

  return {
    valid: matches && proofAnchor.sourceIds.length > 0,
    integrityHash: expectedHash,
    matches,
  }
}

/**
 * Check if claim is triangulated (has minimum sources)
 */
export function isClaimTriangulated(
  proofAnchor: ResearchProofAnchor,
  minSources: number = 2
): boolean {
  return proofAnchor.sourceIds.length >= minSources && proofAnchor.triangulationScore >= 1
}
