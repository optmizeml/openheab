/**
 * BILATERAL TRUST NETWORK — SECTION 6: Economic effect / network metrics
 */

import { createClient } from '@/lib/supabase/server'

export interface NetworkAcceptanceSummary {
  totalPreventedManualReviews: number
  totalPreventedDisputes: number
  totalAutomatedTransactions: number
  bySubjectType: Record<string, { preventedReviews: number; preventedDisputes: number; automated: number }>
}

export async function getNetworkAcceptanceSummary(
  since?: Date
): Promise<NetworkAcceptanceSummary> {
  const supabase = await createClient()
  let query = supabase
    .from('network_acceptance_events')
    .select('subject_type, prevented_manual_reviews, prevented_disputes, automated_transactions')

  if (since) {
    query = query.gte('event_at', since.toISOString())
  }

  const { data } = await query

  const bySubjectType: Record<string, { preventedReviews: number; preventedDisputes: number; automated: number }> = {}
  let totalPreventedManualReviews = 0
  let totalPreventedDisputes = 0
  let totalAutomatedTransactions = 0

  for (const row of data ?? []) {
    const st = (row as any).subject_type ?? 'other'
    if (!bySubjectType[st]) {
      bySubjectType[st] = { preventedReviews: 0, preventedDisputes: 0, automated: 0 }
    }
    const prev = (row as any).prevented_manual_reviews ?? 0
    const disp = (row as any).prevented_disputes ?? 0
    const auto = (row as any).automated_transactions ?? 0
    bySubjectType[st].preventedReviews += prev
    bySubjectType[st].preventedDisputes += disp
    bySubjectType[st].automated += auto
    totalPreventedManualReviews += prev
    totalPreventedDisputes += disp
    totalAutomatedTransactions += auto
  }

  return {
    totalPreventedManualReviews,
    totalPreventedDisputes,
    totalAutomatedTransactions,
    bySubjectType,
  }
}
