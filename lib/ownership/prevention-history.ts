/**
 * PERMANENT OWNERSHIP LAYER - Prevention History
 * 
 * PHASE 4: Track problems avoided, not just actions taken
 */

import { createClient } from '@/lib/supabase/server'

export interface PreventionRecord {
  id: string
  userId: string
  obligationId?: string
  preventionType: 'prevented_charge' | 'avoided_follow_up' | 'auto_handled_renewal' | 'caught_price_increase' | 'prevented_duplicate' | 'other'
  description: string
  estimatedValue?: number
  occurredAt: Date
}

/**
 * Record a prevention (problem avoided)
 */
export async function recordPrevention(
  userId: string,
  prevention: {
    obligationId?: string
    preventionType: PreventionRecord['preventionType']
    description: string
    estimatedValue?: number
  }
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('prevention_history')
    .insert({
      user_id: userId,
      obligation_id: prevention.obligationId || null,
      prevention_type: prevention.preventionType,
      description: prevention.description,
      estimated_value: prevention.estimatedValue || null,
      occurred_at: new Date().toISOString(),
    })
}

/**
 * Get prevention history for user
 */
export async function getPreventionHistory(
  userId: string,
  limit: number = 20
): Promise<PreventionRecord[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('prevention_history')
    .select('*')
    .eq('user_id', userId)
    .order('occurred_at', { ascending: false })
    .limit(limit)

  if (error || !data) {
    return []
  }

  return data.map((row) => ({
    id: row.id,
    userId: row.user_id,
    obligationId: row.obligation_id,
    preventionType: row.prevention_type,
    description: row.description,
    estimatedValue: row.estimated_value,
    occurredAt: new Date(row.occurred_at),
  }))
}

/**
 * Get total value prevented
 */
export async function getTotalPreventedValue(userId: string): Promise<{
  total: number
  last30Days: number
  lifetime: number
}> {
  const supabase = await createClient()
  const now = new Date()
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const { data: all } = await supabase
    .from('prevention_history')
    .select('estimated_value, occurred_at')
    .eq('user_id', userId)
    .not('estimated_value', 'is', null)

  if (!all) {
    return { total: 0, last30Days: 0, lifetime: 0 }
  }

  const lifetime = all.reduce((sum, r) => sum + (r.estimated_value || 0), 0)
  const last30Days = all
    .filter((r) => new Date(r.occurred_at) >= thirtyDaysAgo)
    .reduce((sum, r) => sum + (r.estimated_value || 0), 0)

  return {
    total: lifetime,
    last30Days,
    lifetime,
  }
}
