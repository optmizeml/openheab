/**
 * PHASE 6: Continuous Watch Feedback
 * 
 * Every 24h show "We checked your accounts — no new issues found"
 * Silence = anxiety, periodic reassurance = retention
 */

import { createClient } from '@/lib/supabase/server'

export interface WatchCheckIn {
  id: string
  checkedAt: string
  issuesFound: number
  accountsChecked: number
}

/**
 * Record a watch check-in
 */
export async function recordWatchCheckIn(
  userId: string,
  issuesFound: number,
  accountsChecked: number
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('watch_check_ins')
    .insert({
      user_id: userId,
      issues_found: issuesFound,
      accounts_checked: accountsChecked,
      checked_at: new Date().toISOString(),
    })
}

/**
 * Get most recent watch check-in
 */
export async function getLatestWatchCheckIn(userId: string): Promise<WatchCheckIn | null> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('watch_check_ins')
    .select('*')
    .eq('user_id', userId)
    .order('checked_at', { ascending: false })
    .limit(1)
    .single()
  
  if (error || !data) {
    return null
  }
  
  return {
    id: data.id,
    checkedAt: data.checked_at,
    issuesFound: data.issues_found,
    accountsChecked: data.accounts_checked,
  }
}

/**
 * Check if we should show watch feedback (24h since last check-in)
 */
export async function shouldShowWatchFeedback(userId: string): Promise<boolean> {
  const latest = await getLatestWatchCheckIn(userId)
  
  if (!latest) {
    return true // Never shown before
  }
  
  const lastCheckIn = new Date(latest.checkedAt)
  const now = new Date()
  const hoursSince = (now.getTime() - lastCheckIn.getTime()) / (1000 * 60 * 60)
  
  return hoursSince >= 24
}
