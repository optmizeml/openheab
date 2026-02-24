/**
 * UNIVERSAL LOGIN ORCHESTRATION — SECTION 2.1/2.2: Auth Family Graph + Cross-domain reuse
 * Store relationships: provider, customer_portal, workspace. Reuse strategies across related domains.
 */

import { createClient } from '@/lib/supabase/server'
import { normalizeDomainToAuthFamily } from './access-engine'
import type { AuthFamilyGraph, AuthFamilyRelationType } from './types'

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

/**
 * Add relation to auth family graph.
 */
export async function addAuthFamilyRelation(
  authFamilyKey: string,
  relatedDomain: string,
  relationType: AuthFamilyRelationType,
  confidence: number = 0.7
): Promise<AuthFamilyGraph> {
  const supabase = await createClient()
  const relatedFp = hashDomainFingerprint(relatedDomain)

  const { data: existing } = await supabase
    .from('auth_family_graph')
    .select('*')
    .eq('auth_family_key', authFamilyKey)
    .eq('related_domain_fingerprint', relatedFp)
    .single()

  if (existing) {
    const { data: updated } = await supabase
      .from('auth_family_graph')
      .update({
        relation_type: relationType,
        confidence: Math.min(1, ((existing as any).confidence ?? 0.5) * 0.9 + confidence * 0.1),
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single()
    return mapGraph(updated!)
  }

  const { data: created } = await supabase
    .from('auth_family_graph')
    .insert({
      auth_family_key: authFamilyKey,
      related_domain_fingerprint: relatedFp,
      relation_type: relationType,
      confidence,
    })
    .select()
    .single()

  return mapGraph(created!)
}

/**
 * When strategy succeeds, store for all domains in authFamily graph with lower confidence.
 */
export async function propagateStrategyToFamilyGraph(
  authFamilyKey: string,
  strategyId: string,
  strategyType: string,
  steps: unknown[]
): Promise<void> {
  const supabase = await createClient()
  const { data: graph } = await supabase
    .from('auth_family_graph')
    .select('related_domain_fingerprint')
    .eq('auth_family_key', authFamilyKey)
    .gte('confidence', 0.5)

  const relatedFps = (graph ?? []).map((g: any) => g.related_domain_fingerprint)
  if (relatedFps.length === 0) return

  const { data: surfaces } = await supabase
    .from('auth_surfaces')
    .select('id')
    .in('domain_fingerprint', relatedFps)

  const surfaceIds = (surfaces ?? []).map((s: any) => s.id)
  if (surfaceIds.length === 0) return

  for (const surfaceId of surfaceIds) {
    const { data: existing } = await supabase
      .from('auth_entry_points')
      .select('id')
      .eq('auth_surface_id', surfaceId)
      .eq('path_hint', (steps[0] as any)?.path ?? '/login')
      .single()

    if (!existing) {
      await supabase.from('auth_entry_points').insert({
        auth_surface_id: surfaceId,
        path_hint: (steps[0] as any)?.path ?? '/login',
        label_hints: [],
        method_hints: [strategyType],
        success_rate: 0.4,
      })
    }
  }
}

function mapGraph(row: any): AuthFamilyGraph {
  return {
    id: row.id,
    authFamilyKey: row.auth_family_key,
    relatedDomainFingerprint: row.related_domain_fingerprint,
    relationType: row.relation_type,
    confidence: parseFloat(row.confidence ?? 0.5),
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}
