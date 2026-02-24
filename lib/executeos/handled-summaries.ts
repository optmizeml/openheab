/**
 * Lightweight persistence for responsibility confirmations.
 * Store short summaries only for continuity phrasing in future confirmations.
 * Not a memory feature; no AI summaries or suggestions.
 */

import { createClient } from '@/lib/supabase/server'

export async function saveHandledSummary(
  userId: string,
  goalId: string | null,
  runId: string | null,
  summaryShort: string
): Promise<void> {
  if (!summaryShort.trim()) return
  try {
    const supabase = await createClient()
    await supabase.from('handled_responsibility_summaries').insert({
      user_id: userId,
      goal_id: goalId || null,
      run_id: runId || null,
      summary_short: summaryShort.slice(0, 200),
    })
  } catch (e) {
    console.warn('Failed to save handled summary:', e)
  }
}

export async function getRecentHandledSummaries(
  userId: string,
  limit: number = 10
): Promise<{ summary_short: string; created_at: string }[]> {
  try {
    const supabase = await createClient()
    const { data } = await supabase
      .from('handled_responsibility_summaries')
      .select('summary_short, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit)
    return data || []
  } catch (e) {
    console.warn('Failed to get recent handled summaries:', e)
    return []
  }
}
