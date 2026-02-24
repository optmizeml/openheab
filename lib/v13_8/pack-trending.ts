/**
 * V13.8 — Pack trending engine. Rule-based, anti-gaming. No PII.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { isPackEligibleForTrending, computeInstallFailureRate } from '@/lib/v13_8/pack-quality-gates'

const SCORE_MAX = 1_000_000

/**
 * Rule-based daily trending score. Clamp 0..1_000_000.
 */
export function computeDailyTrendingScore(params: {
  views: number
  installs: number
  shares: number
}): number {
  const { views = 0, installs = 0, shares = 0 } = params
  const score = installs * 10 + shares * 6 + views * 1
  return Math.max(0, Math.min(SCORE_MAX, Math.floor(score)))
}

export interface TrendingPackPayload {
  pack_code: string
  title: string
  summary: string
  category: string
  required_system_categories: string[]
  install_count: number
  share_count: number
  installs_7d: number
  shares_7d: number
}

/**
 * Aggregate pack_events for a day and upsert pack_trending_daily.
 * Also update pack_definitions installs_7d, shares_7d, last_installed_at from last 7 days.
 */
export async function updatePackTrendingForDay(
  supabase: SupabaseClient,
  day: Date
): Promise<void> {
  const service = createServiceClient()
  const dayStr = day.toISOString().slice(0, 10)
  const dayStart = `${dayStr}T00:00:00.000Z`
  const dayEnd = `${dayStr}T23:59:59.999Z`

  const { data: events } = await service
    .from('pack_events')
    .select('pack_code, event_type')
    .gte('created_at', dayStart)
    .lte('created_at', dayEnd)

  const byPack = new Map<
    string,
    { views: number; installs: number; shares: number }
  >()
  for (const row of (events ?? []) as Array<{ pack_code: string; event_type: string }>) {
    let cur = byPack.get(row.pack_code)
    if (!cur) {
      cur = { views: 0, installs: 0, shares: 0 }
      byPack.set(row.pack_code, cur)
    }
    if (row.event_type === 'viewed') cur.views++
    else if (row.event_type === 'installed') cur.installs++
    else if (row.event_type === 'copied') cur.shares++
  }

  for (const [packCode, counts] of byPack) {
    const score = computeDailyTrendingScore(counts)
    await service
      .from('pack_trending_daily')
      .upsert(
        {
          pack_code: packCode,
          day: dayStr,
          views: counts.views,
          installs: counts.installs,
          shares: counts.shares,
          score,
        },
        { onConflict: 'pack_code,day' }
      )
  }

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const { data: last7 } = await service
    .from('pack_events')
    .select('pack_code, event_type, created_at')
    .in('event_type', ['installed', 'copied'])
    .gte('created_at', sevenDaysAgo)

  const installs7dByPack = new Map<string, number>()
  const shares7dByPack = new Map<string, number>()
  const lastInstalledByPack = new Map<string, string>()
  for (const row of (last7 ?? []) as Array<{ pack_code: string; event_type: string; created_at: string }>) {
    if (row.event_type === 'installed') {
      installs7dByPack.set(row.pack_code, (installs7dByPack.get(row.pack_code) ?? 0) + 1)
      const cur = lastInstalledByPack.get(row.pack_code)
      if (!cur || row.created_at > cur) lastInstalledByPack.set(row.pack_code, row.created_at)
    } else if (row.event_type === 'copied') {
      shares7dByPack.set(row.pack_code, (shares7dByPack.get(row.pack_code) ?? 0) + 1)
    }
  }

  const allPacks = new Set([
    ...installs7dByPack.keys(),
    ...shares7dByPack.keys(),
    ...lastInstalledByPack.keys(),
  ])
  for (const packCode of allPacks) {
    await service
      .from('pack_definitions')
      .update({
        installs_7d: installs7dByPack.get(packCode) ?? 0,
        shares_7d: shares7dByPack.get(packCode) ?? 0,
        last_installed_at: lastInstalledByPack.get(packCode) ?? null,
      })
      .eq('pack_code', packCode)
  }
}

const TIMEFRAME_ALLOWLIST = ['today', 'week'] as const
const CATEGORY_ALLOWLIST = ['billing', 'email', 'support', 'dev', 'general'] as const

/**
 * Get trending packs. Safe payload only. Only is_listed and eligible for trending.
 */
export async function getTrendingPacks(
  _supabase: SupabaseClient,
  opts: { timeframe: string; category?: string; page?: number }
): Promise<{ packs: TrendingPackPayload[]; has_more: boolean }> {
  const service = createServiceClient()
  const timeframe =
    TIMEFRAME_ALLOWLIST.includes(opts.timeframe as (typeof TIMEFRAME_ALLOWLIST)[number]) ? opts.timeframe : 'week'
  const category =
    opts.category && CATEGORY_ALLOWLIST.includes(opts.category as (typeof CATEGORY_ALLOWLIST)[number])
      ? opts.category
      : null
  const page = Math.max(1, Math.min(10, opts.page ?? 1))
  const pageSize = 20

  const today = new Date().toISOString().slice(0, 10)
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

  if (timeframe === 'today') {
    const { data: rows } = await service
      .from('pack_trending_daily')
      .select('pack_code, score')
      .eq('day', today)
      .order('score', { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1)
    const codes = (rows ?? []).map((r: { pack_code: string }) => r.pack_code)
    if (codes.length === 0) {
      return { packs: [], has_more: false }
    }
    const { data: defs } = await service
      .from('pack_definitions')
      .select('pack_code, title, summary, category, required_system_categories, install_count, share_count, installs_7d, shares_7d')
      .eq('is_listed', true)
      .in('pack_code', codes)
    let list = (defs ?? []) as TrendingPackPayload[]
    if (category) list = list.filter((p) => p.category === category)
    const order = new Map(codes.map((c, i) => [c, i]))
    list.sort((a, b) => (order.get(a.pack_code) ?? 999) - (order.get(b.pack_code) ?? 999))
    const eligible: TrendingPackPayload[] = []
    for (const p of list) {
      const ok = await isPackEligibleForTrending(service as unknown as SupabaseClient, p.pack_code)
      if (ok) eligible.push(p)
    }
    return { packs: eligible.slice(0, pageSize), has_more: eligible.length > pageSize }
  }

  const { data: rows } = await service
    .from('pack_trending_daily')
    .select('pack_code, score')
    .gte('day', weekAgo)
    .lte('day', today)
  const sumByPack = new Map<string, number>()
  for (const r of (rows ?? []) as Array<{ pack_code: string; score: number }>) {
    sumByPack.set(r.pack_code, (sumByPack.get(r.pack_code) ?? 0) + r.score)
  }
  const sorted = [...sumByPack.entries()].sort((a, b) => b[1] - a[1])
  const codes = sorted.slice((page - 1) * pageSize, page * pageSize).map(([c]) => c)
  if (codes.length === 0) {
    return { packs: [], has_more: sorted.length > page * pageSize }
  }
  const { data: defs } = await service
    .from('pack_definitions')
    .select('pack_code, title, summary, category, required_system_categories, install_count, share_count, installs_7d, shares_7d')
    .eq('is_listed', true)
    .in('pack_code', codes)
  let list = (defs ?? []) as TrendingPackPayload[]
  if (category) list = list.filter((p) => p.category === category)
  const order = new Map(codes.map((c, i) => [c, i]))
  list.sort((a, b) => (order.get(a.pack_code) ?? 999) - (order.get(b.pack_code) ?? 999))
  const eligible: TrendingPackPayload[] = []
  for (const p of list) {
    const ok = await isPackEligibleForTrending(service as unknown as SupabaseClient, p.pack_code)
    if (ok) eligible.push(p)
  }
  return {
    packs: eligible.slice(0, pageSize),
    has_more: sorted.length > page * pageSize,
  }
}

/**
 * Whether to list pack in trending (not direct link). Quality gate: hide if installs_7d > 0 and failure rate > 40%.
 */
export async function shouldListPack(
  supabase: SupabaseClient,
  packDef: { pack_code: string; is_listed?: boolean; installs_7d?: number }
): Promise<boolean> {
  if (packDef.is_listed === false) return false
  const rate = await computeInstallFailureRate(supabase, packDef.pack_code, 7)
  const installs7d = packDef.installs_7d ?? 0
  if (installs7d > 0 && rate > 0.4) return false
  return true
}

/**
 * Top N pack codes by summed trending score this week, eligible only.
 */
export async function getTopEligibleTrendingPackCodes(
  _supabase: SupabaseClient,
  limit: number = 6
): Promise<string[]> {
  const service = createServiceClient()
  const today = new Date().toISOString().slice(0, 10)
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const { data: rows } = await service
    .from('pack_trending_daily')
    .select('pack_code, score')
    .gte('day', weekAgo)
    .lte('day', today)
  const sumByPack = new Map<string, number>()
  for (const r of (rows ?? []) as Array<{ pack_code: string; score: number }>) {
    sumByPack.set(r.pack_code, (sumByPack.get(r.pack_code) ?? 0) + r.score)
  }
  const sorted = [...sumByPack.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)
  const result: string[] = []
  for (const code of sorted) {
    if (result.length >= limit) break
    const ok = await isPackEligibleForTrending(service as unknown as SupabaseClient, code)
    if (ok) result.push(code)
  }
  return result
}
