/**
 * UNIVERSAL PORTAL INTELLIGENCE LAYER — SECTION 7: Coverage Metric
 * Track global coverage stats: total domains seen, operable, avg attempts, zero-touch success rate.
 * ExecutionOS Coverage % = % of encountered domains solvable without exploration.
 */

import { createClient } from '@/lib/supabase/server'
import type { CoverageStats } from './types'

/**
 * Update coverage stats when domain encountered or operated.
 */
export async function updateCoverageStats(
  domainEncountered: boolean = false,
  domainOperable: boolean = false,
  attemptsToSuccess?: number,
  zeroTouchSuccess: boolean = false
): Promise<void> {
  const supabase = await createClient()

  const { data: existing } = await supabase.from('coverage_stats').select('*').limit(1).single()

  if (!existing) {
    await supabase.from('coverage_stats').insert({
      total_domains_seen: domainEncountered ? 1 : 0,
      total_domains_operable: domainOperable ? 1 : 0,
      avg_attempts_to_success: attemptsToSuccess ?? null,
      zero_touch_success_rate: zeroTouchSuccess ? 1.0 : 0.0,
    })
    return
  }

  const updates: Record<string, unknown> = {
    last_updated_at: new Date().toISOString(),
  }

  if (domainEncountered) {
    updates.total_domains_seen = (existing.total_domains_seen ?? 0) + 1
  }

  if (domainOperable) {
    updates.total_domains_operable = (existing.total_domains_operable ?? 0) + 1
  }

  if (attemptsToSuccess !== undefined) {
    const currentAvg = parseFloat(existing.avg_attempts_to_success ?? 0)
    const currentSeen = existing.total_domains_operable ?? 0
    const newAvg = currentSeen > 0 ? (currentAvg * currentSeen + attemptsToSuccess) / (currentSeen + 1) : attemptsToSuccess
    updates.avg_attempts_to_success = newAvg
  }

  if (zeroTouchSuccess !== undefined) {
    const currentRate = parseFloat(existing.zero_touch_success_rate ?? 0)
    const currentSeen = existing.total_domains_seen ?? 0
    const newRate = currentSeen > 0 ? (currentRate * currentSeen + (zeroTouchSuccess ? 1 : 0)) / (currentSeen + 1) : (zeroTouchSuccess ? 1 : 0)
    updates.zero_touch_success_rate = newRate
  }

  await supabase.from('coverage_stats').update(updates).eq('id', existing.id)
}

/**
 * Get current coverage stats.
 */
export async function getCoverageStats(): Promise<CoverageStats | null> {
  const supabase = await createClient()
  const { data } = await supabase.from('coverage_stats').select('*').limit(1).single()

  if (!data) return null

  return {
    id: data.id,
    totalDomainsSeen: parseInt(data.total_domains_seen ?? 0, 10),
    totalDomainsOperable: parseInt(data.total_domains_operable ?? 0, 10),
    avgAttemptsToSuccess: data.avg_attempts_to_success ? parseFloat(data.avg_attempts_to_success) : undefined,
    zeroTouchSuccessRate: data.zero_touch_success_rate ? parseFloat(data.zero_touch_success_rate) : undefined,
    lastUpdatedAt: new Date(data.last_updated_at),
    createdAt: new Date(data.created_at),
  }
}

/**
 * Calculate ExecutionOS Coverage %: % of encountered domains solvable without exploration.
 */
export async function calculateCoveragePercentage(): Promise<number> {
  const stats = await getCoverageStats()
  if (!stats || stats.totalDomainsSeen === 0) return 0

  const supabase = await createClient()
  const { data: domains } = await supabase
    .from('domain_access_profiles')
    .select('domain')
    .limit(1000)

  if (!domains || domains.length === 0) return 0

  const { resolvePortalBlueprint } = await import('./portal-blueprint-resolver')
  let operableWithoutExploration = 0
  for (const d of domains) {
    const domain = (d as any).domain
    if (domain) {
      try {
        const res = await resolvePortalBlueprint(domain, 'custom')
        if (res.useBlueprint) {
          operableWithoutExploration++
        }
      } catch {
        continue
      }
    }
  }

  return domains.length > 0 ? (operableWithoutExploration / domains.length) * 100 : 0
}
