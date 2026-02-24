/**
 * PHASE 7: User Ready For Payment Event
 * 
 * Emits UserReadyForPayment event when user reaches conversion threshold
 */

import { createClient } from '@/lib/supabase/server'
import { calculateValueLedger } from './value-ledger'
import { checkUsageStatus } from './usage-limits'

export interface UserReadyForPaymentEvent {
  userId: string
  valueGenerated: number
  usagePercent: number
  responsibilitiesActive: number
  timestamp: string
}

/**
 * Check if user is ready for payment and emit event
 */
export async function checkAndEmitPaymentReadiness(userId: string): Promise<UserReadyForPaymentEvent | null> {
  const supabase = await createClient()
  
  const valueData = await calculateValueLedger(userId)
  const usageStatus = await checkUsageStatus(userId)
  
  // Get active responsibilities count
  const { count: responsibilitiesActive } = await supabase
    .from('responsibilities')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('state', ['stable', 'scaling', 'under_converting'])
  
  const valueGenerated = valueData.lifetime.moneySaved
  const valueThreshold = 50 // $50 minimum
  
  // Check if user meets criteria
  const meetsValueThreshold = valueGenerated >= valueThreshold
  const meetsUsageThreshold = usageStatus.usagePercent >= 70
  
  if (!meetsValueThreshold && !meetsUsageThreshold) {
    return null // Not ready yet
  }
  
  // Check if event already emitted recently (within last 7 days)
  const weekAgo = new Date()
  weekAgo.setDate(weekAgo.getDate() - 7)
  
  const { data: existingEvents } = await supabase
    .from('user_events')
    .select('*')
    .eq('user_id', userId)
    .eq('event_type', 'user_ready_for_payment')
    .gte('created_at', weekAgo.toISOString())
    .limit(1)
  
  if (existingEvents && existingEvents.length > 0) {
    return null // Already emitted recently
  }
  
  // Emit event
  const event: UserReadyForPaymentEvent = {
    userId,
    valueGenerated,
    usagePercent: usageStatus.usagePercent,
    responsibilitiesActive: responsibilitiesActive || 0,
    timestamp: new Date().toISOString(),
  }
  
  // Store event (assuming user_events table exists, or create it)
  try {
    await supabase
      .from('user_events')
      .insert({
        user_id: userId,
        event_type: 'user_ready_for_payment',
        event_data: event,
        created_at: new Date().toISOString(),
      })
  } catch {
    // Table might not exist yet, that's okay
    console.log('User events table not available, skipping storage')
  }
  
  return event
}
