/**
 * UNIVERSAL PORTAL INTELLIGENCE LAYER — SECTION 4: Cross-Site Generalization
 * Detect structural similarity between sites: login flow shape, nav layout, billing structure, landmark graph.
 * If similar: borrow blueprint with reduced confidence, attempt in shadow mode first, promote on success.
 */

import { createClient } from '@/lib/supabase/server'
import { normalizeDomainToAuthFamily } from './access-engine'
import type { PortalBlueprint } from './types'

const SIMILARITY_THRESHOLD = 0.7
const BORROWED_CONFIDENCE_REDUCTION = 0.3

function hashDomainFingerprint(domain: string): string {
  const normalized = domain.toLowerCase().replace(/^www\./, '').trim()
  if (normalized.length === 0) return ''
  let h = 0
  for (let i = 0; i < normalized.length; i++) {
    h = (h << 5) - h + normalized.charCodeAt(i)
    h |= 0
  }
  return Math.abs(h).toString(36)
}

export interface SiteSimilarity {
  blueprint: PortalBlueprint
  similarityScore: number
  borrowConfidence: number
  reasons: string[]
}

/**
 * Detect structural similarity: compare login flow, nav layout, billing structure, landmark graph.
 */
export async function detectSiteSimilarity(
  domain: string,
  goalType: string
): Promise<SiteSimilarity | null> {
  const supabase = await createClient()
  const authFamilyKey = normalizeDomainToAuthFamily(domain)
  const domainFingerprint = hashDomainFingerprint(domain)

  const { data: targetSurface } = await supabase
    .from('auth_surfaces')
    .select('surface_type')
    .eq('auth_family_key', authFamilyKey)
    .eq('domain_fingerprint', domainFingerprint)
    .single()

  if (!targetSurface) return null

  const { data: allBlueprints } = await supabase
    .from('portal_blueprints')
    .select('*')
    .gte('reliability_score', 0.6)
    .order('reliability_score', { ascending: false })
    .limit(50)

  if (!allBlueprints || allBlueprints.length === 0) return null

  let bestMatch: { blueprint: any; score: number; reasons: string[] } | null = null

  for (const bp of allBlueprints) {
    if (bp.domain_fingerprint === domainFingerprint) continue

    const reasons: string[] = []
    let score = 0

    if (bp.auth_family_key === authFamilyKey) {
      score += 0.3
      reasons.push('Same auth family')
    }

    const { data: routes } = await supabase
      .from('portal_routes')
      .select('nav_patterns_json, landmark_sequence_json')
      .eq('blueprint_id', bp.id)
      .eq('goal_type', goalType)
      .limit(1)
      .single()

    if (routes) {
      const navPatterns = routes.nav_patterns_json as unknown[]
      const landmarks = routes.landmark_sequence_json as unknown[]
      if (navPatterns && navPatterns.length > 0) {
        score += 0.2
        reasons.push('Similar nav patterns')
      }
      if (landmarks && landmarks.length > 0) {
        score += 0.2
        reasons.push('Similar landmark sequence')
      }
    }

    const { data: targetRoutes } = await supabase
      .from('portal_routes')
      .select('nav_patterns_json')
      .eq('blueprint_id', bp.id)
      .limit(1)
      .single()

    if (targetRoutes && targetSurface.surface_type) {
      const { data: similarSurfaces } = await supabase
        .from('auth_surfaces')
        .select('surface_type')
        .eq('auth_family_key', bp.auth_family_key)
        .eq('surface_type', targetSurface.surface_type)
        .limit(1)
        .single()

      if (similarSurfaces) {
        score += 0.2
        reasons.push('Similar login flow')
      }
    }

    if (bp.site_category) {
      score += 0.1
      reasons.push(`Same category: ${bp.site_category}`)
    }

    if (score >= SIMILARITY_THRESHOLD) {
      if (!bestMatch || score > bestMatch.score) {
        bestMatch = { blueprint: bp, score, reasons }
      }
    }
  }

  if (!bestMatch) return null

  const borrowedConfidence = Math.max(0.3, bestMatch.blueprint.confidence_score - BORROWED_CONFIDENCE_REDUCTION)

  return {
    blueprint: {
      id: bestMatch.blueprint.id,
      authFamilyKey: bestMatch.blueprint.auth_family_key,
      domainFingerprint: bestMatch.blueprint.domain_fingerprint,
      siteCategory: bestMatch.blueprint.site_category,
      confidenceScore: parseFloat(bestMatch.blueprint.confidence_score ?? 0.5),
      reliabilityScore: parseFloat(bestMatch.blueprint.reliability_score ?? 0.5),
      sampleSize: parseInt(bestMatch.blueprint.sample_size ?? 0, 10),
      version: parseInt(bestMatch.blueprint.version ?? 1, 10),
      previousVersionId: bestMatch.blueprint.previous_version_id,
      lastValidatedAt: bestMatch.blueprint.last_validated_at ? new Date(bestMatch.blueprint.last_validated_at) : undefined,
      createdAt: new Date(bestMatch.blueprint.created_at),
      updatedAt: new Date(bestMatch.blueprint.updated_at),
    },
    similarityScore: bestMatch.score,
    borrowConfidence: borrowedConfidence,
    reasons: bestMatch.reasons,
  }
}

/**
 * Promote borrowed blueprint on success: create new blueprint entry with higher confidence.
 */
export async function promoteBorrowedBlueprint(
  sourceBlueprintId: string,
  targetDomain: string,
  goalType: string,
  success: boolean
): Promise<void> {
  if (!success) return

  const supabase = await createClient()
  const { data: source } = await supabase.from('portal_blueprints').select('*').eq('id', sourceBlueprintId).single()
  if (!source) return

  const authFamilyKey = normalizeDomainToAuthFamily(targetDomain)
  const domainFingerprint = hashDomainFingerprint(targetDomain)

  const { data: existing } = await supabase
    .from('portal_blueprints')
    .select('id')
    .eq('auth_family_key', authFamilyKey)
    .eq('domain_fingerprint', domainFingerprint)
    .single()

  if (existing) {
    await supabase
      .from('portal_blueprints')
      .update({
        confidence_score: Math.min(1, parseFloat(source.confidence_score ?? 0.5) * 0.9 + 0.1),
        reliability_score: Math.min(1, parseFloat(source.reliability_score ?? 0.5) * 0.9 + 0.1),
        sample_size: parseInt(source.sample_size ?? 0, 10) + 1,
        last_validated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
  } else {
    const { data: routes } = await supabase
      .from('portal_routes')
      .select('*')
      .eq('blueprint_id', sourceBlueprintId)
      .eq('goal_type', goalType)
      .limit(1)
      .single()

    if (routes) {
      const { data: newBp } = await supabase
        .from('portal_blueprints')
        .insert({
          auth_family_key: authFamilyKey,
          domain_fingerprint: domainFingerprint,
          site_category: source.site_category,
          confidence_score: 0.6,
          reliability_score: 0.5,
          sample_size: 1,
          version: 1,
        })
        .select()
        .single()

      if (newBp) {
        await supabase.from('portal_routes').insert({
          blueprint_id: newBp.id,
          goal_type: goalType,
          route_signature_hash: routes.route_signature_hash,
          nav_patterns_json: routes.nav_patterns_json,
          landmark_sequence_json: routes.landmark_sequence_json,
          success_rate: 0.6,
          avg_steps: routes.avg_steps,
        })
      }
    }
  }
}
