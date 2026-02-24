/**
 * UNIVERSAL PORTAL INTELLIGENCE LAYER — SECTION 3: Using Blueprints Before Exploration
 * Order: portal_blueprints (global) → org skills → user skills → explore
 * If blueprint confidence > threshold: skip exploration entirely, use blueprint route immediately.
 */

import { createClient } from '@/lib/supabase/server'
import { normalizeDomainToAuthFamily } from './access-engine'
import type { PortalBlueprint, PortalRoute, PortalVerifier } from './types'

const BLUEPRINT_CONFIDENCE_THRESHOLD = 0.6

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

export interface BlueprintResolution {
  blueprint: PortalBlueprint | null
  route: PortalRoute | null
  verifier: PortalVerifier | null
  useBlueprint: boolean
  reason: string
}

/**
 * Resolve portal blueprint for domain + goal type.
 * Returns blueprint if confidence > threshold, otherwise null.
 */
export async function resolvePortalBlueprint(
  domain: string,
  goalType: string
): Promise<BlueprintResolution> {
  const supabase = await createClient()
  const authFamilyKey = normalizeDomainToAuthFamily(domain)
  const domainFingerprint = hashDomainFingerprint(domain)

  const { data: blueprint } = await supabase
    .from('portal_blueprints')
    .select('*')
    .eq('auth_family_key', authFamilyKey)
    .eq('domain_fingerprint', domainFingerprint)
    .gte('confidence_score', BLUEPRINT_CONFIDENCE_THRESHOLD)
    .gte('reliability_score', 0.5)
    .order('reliability_score', { ascending: false })
    .order('version', { ascending: false })
    .limit(1)
    .single()

  if (!blueprint) {
    return {
      blueprint: null,
      route: null,
      verifier: null,
      useBlueprint: false,
      reason: 'No blueprint found for domain',
    }
  }

  const mappedBlueprint = mapBlueprint(blueprint)

  const { data: route } = await supabase
    .from('portal_routes')
    .select('*')
    .eq('blueprint_id', mappedBlueprint.id)
    .eq('goal_type', goalType)
    .order('success_rate', { ascending: false })
    .limit(1)
    .single()

  const { data: verifier } = await supabase
    .from('portal_verifiers')
    .select('*')
    .eq('blueprint_id', mappedBlueprint.id)
    .eq('goal_type', goalType)
    .single()

  if (!route) {
    return {
      blueprint: mappedBlueprint,
      route: null,
      verifier: verifier ? mapVerifier(verifier) : null,
      useBlueprint: false,
      reason: 'No route found for goal type',
    }
  }

  return {
    blueprint: mappedBlueprint,
    route: mapRoute(route),
    verifier: verifier ? mapVerifier(verifier) : null,
    useBlueprint: true,
    reason: `Using blueprint v${mappedBlueprint.version} (confidence: ${mappedBlueprint.confidenceScore.toFixed(2)})`,
  }
}

/**
 * Check if blueprint exists for domain (even if below threshold).
 */
export async function hasBlueprint(domain: string): Promise<boolean> {
  const supabase = await createClient()
  const authFamilyKey = normalizeDomainToAuthFamily(domain)
  const domainFingerprint = hashDomainFingerprint(domain)

  const { data } = await supabase
    .from('portal_blueprints')
    .select('id')
    .eq('auth_family_key', authFamilyKey)
    .eq('domain_fingerprint', domainFingerprint)
    .limit(1)
    .single()

  return !!data
}

function mapBlueprint(row: any): PortalBlueprint {
  return {
    id: row.id,
    authFamilyKey: row.auth_family_key,
    domainFingerprint: row.domain_fingerprint,
    siteCategory: row.site_category,
    confidenceScore: parseFloat(row.confidence_score ?? 0.5),
    reliabilityScore: parseFloat(row.reliability_score ?? 0.5),
    sampleSize: parseInt(row.sample_size ?? 0, 10),
    version: parseInt(row.version ?? 1, 10),
    previousVersionId: row.previous_version_id,
    lastValidatedAt: row.last_validated_at ? new Date(row.last_validated_at) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

function mapRoute(row: any): PortalRoute {
  return {
    id: row.id,
    blueprintId: row.blueprint_id,
    goalType: row.goal_type,
    routeSignatureHash: row.route_signature_hash,
    navPatternsJson: row.nav_patterns_json ?? [],
    landmarkSequenceJson: row.landmark_sequence_json ?? [],
    successRate: parseFloat(row.success_rate ?? 0.5),
    avgSteps: row.avg_steps ? parseFloat(row.avg_steps) : undefined,
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at) : undefined,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

function mapVerifier(row: any): PortalVerifier {
  return {
    id: row.id,
    blueprintId: row.blueprint_id,
    goalType: row.goal_type,
    independenceClassesJson: row.independence_classes_json ?? [],
    signalsJson: row.signals_json ?? [],
    reliabilityScore: parseFloat(row.reliability_score ?? 0.5),
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
