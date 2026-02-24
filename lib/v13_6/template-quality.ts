/**
 * V13.6 — Deterministic quality score from template events (last 30 days). 0..100.
 */

import { createServiceClient } from '@/lib/supabase/service'

const WINDOW_DAYS = 30

export function computeQualityScore(
  installSuccess: number,
  installFailed: number,
  viewCount: number
): number {
  let base = 0
  if (installSuccess >= 5) base += 40
  const total = installSuccess + installFailed + 1
  const successRate = installSuccess / total
  base += Math.floor(successRate * 50)
  if (viewCount >= 50 && installSuccess < 2) base -= 15
  return Math.max(0, Math.min(100, base))
}

export async function updateQualityScoresForAllTemplates(): Promise<number> {
  const service = createServiceClient()
  const windowStart = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()

  const { data: templates } = await service
    .from('routine_templates')
    .select('template_code')

  if (!templates?.length) return 0

  let updated = 0
  for (const row of templates as Array<{ template_code: string }>) {
    const code = row.template_code
    const { data: events } = await service
      .from('routine_template_events')
      .select('event_type')
      .eq('template_code', code)
      .gte('created_at', windowStart)

    const list = (events ?? []) as Array<{ event_type: string }>
    const installSuccess = list.filter((e) => e.event_type === 'installed').length
    const installFailed = list.filter((e) => e.event_type === 'install_failed').length
    const viewCount = list.filter((e) => e.event_type === 'viewed').length

    const quality_score = computeQualityScore(installSuccess, installFailed, viewCount)
    await service
      .from('routine_templates')
      .update({ quality_score })
      .eq('template_code', code)
    updated++
  }
  return updated
}
