/**
 * PHASE 5: Flow Reordering
 * 
 * Sort risk signals, guard suggestions, proof sections
 * by highest historical activation impact
 */

import { createClient } from '@/lib/supabase/server'

export interface FlowItem {
  id: string
  type: 'risk_signal' | 'guard_suggestion' | 'proof'
  activationRate: number
  order: number
}

/**
 * Get optimal order for risk signals
 */
export async function getOptimalRiskSignalOrder(signalIds: string[]): Promise<string[]> {
  const supabase = await createClient()
  
  // Check if system is frozen
  const { data: control } = await supabase
    .from('optimizer_control')
    .select('system_frozen')
    .eq('id', 'main')
    .single()
  
  if (control?.system_frozen) {
    return signalIds // Return original order if frozen
  }
  
  // Get activation rates for each signal type
  // This would track which signal types lead to guard activation
  const activationRates: Record<string, number> = {}
  
  for (const signalId of signalIds) {
    // Get signal type from risk_signals table
    const { data: signal } = await supabase
      .from('risk_signals')
      .select('type')
      .eq('id', signalId)
      .single()
    
    if (signal) {
      // Get activation rate for this signal type
      const { data: activations } = await supabase
        .from('user_events')
        .select('*', { count: 'exact', head: true })
        .eq('event', 'first_guard_created')
        .contains('metadata', { riskSignalType: signal.type })
      
      // For now, use default ordering
      // In production, this would track actual conversion rates
      activationRates[signalId] = 0.5 // Default
    }
  }
  
  // Sort by activation rate (highest first)
  return signalIds.sort((a, b) => {
    const rateA = activationRates[a] || 0
    const rateB = activationRates[b] || 0
    return rateB - rateA
  })
}

/**
 * Get optimal order for guard suggestions
 */
export async function getOptimalGuardSuggestionOrder(suggestionIds: string[]): Promise<string[]> {
  // Similar logic to risk signals
  // For now, return original order
  return suggestionIds
}
