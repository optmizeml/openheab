/**
 * UNIVERSAL PORTAL INTELLIGENCE LAYER — SECTION 5: Self-Validation Network
 * Each time blueprint runs successfully: increment reliability.
 * If failures spike: degrade blueprint.
 * If redesign detected: fork new version, keep old for fallback.
 * Blueprint reliability = network consensus, not single user learning.
 */

import { createClient } from '@/lib/supabase/server'
import type { PortalBlueprint } from './types'

const RELIABILITY_INCREMENT = 0.05
const RELIABILITY_DECREMENT = 0.1
const FAILURE_SPIKE_THRESHOLD = 3
const FAILURE_WINDOW_MINUTES = 30

/**
 * Record blueprint run result: increment/decrement reliability based on success/failure.
 */
export async function recordBlueprintRun(
  blueprintId: string,
  success: boolean,
  goalType: string
): Promise<void> {
  const supabase = await createClient()

  const { data: blueprint } = await supabase.from('portal_blueprints').select('*').eq('id', blueprintId).single()
  if (!blueprint) return

  const currentReliability = parseFloat(blueprint.reliability_score ?? 0.5)
  const currentSampleSize = parseInt(blueprint.sample_size ?? 0, 10)

  if (success) {
    const newReliability = Math.min(1, currentReliability + RELIABILITY_INCREMENT)
    await supabase
      .from('portal_blueprints')
      .update({
        reliability_score: newReliability,
        sample_size: currentSampleSize + 1,
        last_validated_at: new Date().toISOString(),
      })
      .eq('id', blueprintId)

    const { data: route } = await supabase
      .from('portal_routes')
      .select('success_rate')
      .eq('blueprint_id', blueprintId)
      .eq('goal_type', goalType)
      .single()

    if (route) {
      const currentRate = parseFloat(route.success_rate ?? 0.5)
      const newRate = Math.min(1, currentRate * 0.95 + 0.1)
      await supabase
        .from('portal_routes')
        .update({
          success_rate: newRate,
          last_used_at: new Date().toISOString(),
        })
        .eq('blueprint_id', blueprintId)
        .eq('goal_type', goalType)
    }
  } else {
    const recentFailures = await checkRecentFailures(blueprintId, goalType)
    if (recentFailures >= FAILURE_SPIKE_THRESHOLD) {
      await degradeBlueprint(blueprintId)
    } else {
      const newReliability = Math.max(0, currentReliability - RELIABILITY_DECREMENT)
      await supabase
        .from('portal_blueprints')
        .update({
          reliability_score: newReliability,
        })
        .eq('id', blueprintId)
    }
  }
}

async function checkRecentFailures(blueprintId: string, goalType: string): Promise<number> {
  const supabase = await createClient()
  const windowStart = new Date(Date.now() - FAILURE_WINDOW_MINUTES * 60 * 1000).toISOString()

  const { data: runs } = await supabase
    .from('execution_runs')
    .select('id')
    .eq('metadata->>blueprintId', blueprintId)
    .eq('metadata->>goalType', goalType)
    .gte('created_at', windowStart)
    .eq('status', 'failed')

  return (runs ?? []).length
}

/**
 * Degrade blueprint: reduce reliability significantly, mark for review.
 */
async function degradeBlueprint(blueprintId: string): Promise<void> {
  const supabase = await createClient()
  const { data: blueprint } = await supabase.from('portal_blueprints').select('*').eq('id', blueprintId).single()
  if (!blueprint) return

  const currentReliability = parseFloat(blueprint.reliability_score ?? 0.5)
  const degradedReliability = Math.max(0.2, currentReliability - 0.3)

  await supabase
    .from('portal_blueprints')
    .update({
      reliability_score: degradedReliability,
    })
    .eq('id', blueprintId)
}

/**
 * Detect redesign: if failure pattern suggests UI change, fork new version.
 */
export async function detectRedesignAndFork(blueprintId: string): Promise<PortalBlueprint | null> {
  const supabase = await createClient()
  const { data: blueprint } = await supabase.from('portal_blueprints').select('*').eq('id', blueprintId).single()
  if (!blueprint) return null

  const recentFailures = await checkRecentFailures(blueprintId, '')
  const currentReliability = parseFloat(blueprint.reliability_score ?? 0.5)

  if (recentFailures >= FAILURE_SPIKE_THRESHOLD && currentReliability < 0.4) {
    const newVersion = (parseInt(blueprint.version ?? 1, 10) + 1)
    const { data: forked } = await supabase
      .from('portal_blueprints')
      .insert({
        auth_family_key: blueprint.auth_family_key,
        domain_fingerprint: blueprint.domain_fingerprint,
        site_category: blueprint.site_category,
        confidence_score: 0.5,
        reliability_score: 0.5,
        sample_size: 0,
        version: newVersion,
        previous_version_id: blueprintId,
      })
      .select()
      .single()

    if (forked) {
      const { data: routes } = await supabase.from('portal_routes').select('*').eq('blueprint_id', blueprintId)
      if (routes) {
        for (const route of routes) {
          await supabase.from('portal_routes').insert({
            blueprint_id: forked.id,
            goal_type: route.goal_type,
            route_signature_hash: route.route_signature_hash,
            nav_patterns_json: route.nav_patterns_json,
            landmark_sequence_json: route.landmark_sequence_json,
            success_rate: 0.5,
            avg_steps: route.avg_steps,
          })
        }
      }

      return {
        id: forked.id,
        authFamilyKey: forked.auth_family_key,
        domainFingerprint: forked.domain_fingerprint,
        siteCategory: forked.site_category,
        confidenceScore: parseFloat(forked.confidence_score ?? 0.5),
        reliabilityScore: parseFloat(forked.reliability_score ?? 0.5),
        sampleSize: parseInt(forked.sample_size ?? 0, 10),
        version: newVersion,
        previousVersionId: blueprintId,
        lastValidatedAt: undefined,
        createdAt: new Date(forked.created_at),
        updatedAt: new Date(forked.updated_at),
      }
    }
  }

  return null
}
