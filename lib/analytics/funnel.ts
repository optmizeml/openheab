/**
 * PHASE 4: Drop-off Snapshot
 * 
 * Compute activation stats for funnel steps
 */

import { createClient } from '@/lib/supabase/server'

export interface ActivationStats {
  step: string
  usersEntered: number
  usersCompleted: number
  conversionRate: number
}

const FUNNEL_STEPS = [
  { name: 'landing_viewed', next: 'connect_clicked' },
  { name: 'connect_clicked', next: 'account_connected' },
  { name: 'account_connected', next: 'risk_signals_seen' },
  { name: 'risk_signals_seen', next: 'first_guard_created' },
  { name: 'first_guard_created', next: 'first_action_completed' },
  { name: 'first_action_completed', next: 'first_value_seen' },
  { name: 'first_value_seen', next: 'continue_clicked' },
  { name: 'continue_clicked', next: 'payment_started' },
  { name: 'payment_started', next: 'payment_completed' },
]

/**
 * Compute activation stats snapshot
 */
export async function computeActivationStats(): Promise<ActivationStats[]> {
  const supabase = await createClient()
  
  const stats: ActivationStats[] = []
  
  for (const step of FUNNEL_STEPS) {
    // Count users who entered this step
    const { count: usersEntered } = await supabase
      .from('user_events')
      .select('*', { count: 'exact', head: true })
      .eq('event', step.name)
    
    // Count users who completed next step (conversion)
    const { count: usersCompleted } = await supabase
      .from('user_events')
      .select('user_id', { count: 'exact', head: true })
      .eq('event', step.next)
      .not('user_id', 'is', null)
    
    const entered = usersEntered || 0
    const completed = usersCompleted || 0
    const conversionRate = entered > 0 ? (completed / entered) * 100 : 0
    
    stats.push({
      step: step.name,
      usersEntered: entered,
      usersCompleted: completed,
      conversionRate: Math.round(conversionRate * 100) / 100,
    })
    
    // Save snapshot
    await supabase
      .from('activation_stats')
      .insert({
        step: step.name,
        users_entered: entered,
        users_completed: completed,
        conversion_rate: conversionRate,
        snapshot_at: new Date().toISOString(),
      })
  }
  
  return stats
}

/**
 * Get latest activation stats
 */
export async function getLatestActivationStats(): Promise<ActivationStats[]> {
  const supabase = await createClient()
  
  // Get most recent snapshot for each step
  const stats: ActivationStats[] = []
  
  for (const step of FUNNEL_STEPS) {
    const { data } = await supabase
      .from('activation_stats')
      .select('*')
      .eq('step', step.name)
      .order('snapshot_at', { ascending: false })
      .limit(1)
      .single()
    
    if (data) {
      stats.push({
        step: data.step,
        usersEntered: data.users_entered,
        usersCompleted: data.users_completed,
        conversionRate: parseFloat(data.conversion_rate || '0'),
      })
    }
  }
  
  return stats
}

/**
 * Get hesitation points (where users drop off)
 */
export async function getHesitationPoints(): Promise<Array<{
  event: string
  count: number
  percentage: number
}>> {
  const supabase = await createClient()
  
  const hesitationEvents: string[] = [
    'faq_opened',
    'left_during_connect',
    'left_after_risk',
    'guard_suggestion_ignored',
    'pricing_viewed_multiple_times',
  ]
  
  const results = []
  
  for (const event of hesitationEvents) {
    const { count } = await supabase
      .from('user_events')
      .select('*', { count: 'exact', head: true })
      .eq('event', event)
    
    results.push({
      event,
      count: count || 0,
      percentage: 0, // Will calculate relative to funnel
    })
  }
  
  // Get total landing views for percentage
  const { count: totalLanding } = await supabase
    .from('user_events')
    .select('*', { count: 'exact', head: true })
    .eq('event', 'landing_viewed')
  
  const total = totalLanding || 1
  
  return results.map(r => ({
    ...r,
    percentage: Math.round((r.count / total) * 100 * 100) / 100,
  }))
}
