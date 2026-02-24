/**
 * PHASE 1: Passive Scan
 * 
 * Run detection silently when user connects account but before guards exist
 * Generate RiskSignal objects without auto-fixing
 */

import { createClient } from '@/lib/supabase/server'

export type RiskSignalType = 
  | 'recurring_charge'
  | 'trial_ending'
  | 'duplicate_charge'
  | 'price_increase'
  | 'unused_subscription'

export interface RiskSignal {
  id: string
  userId: string
  type: RiskSignalType
  confidence: number // 0-1
  description: string
  detectedAt: string
  metadata?: Record<string, unknown>
}

/**
 * Run passive scan for a user
 * PHASE 7: Privacy safety - never show merchant names, amounts, or make financial claims
 */
export async function runPassiveScan(userId: string): Promise<RiskSignal[]> {
  const supabase = await createClient()
  
  // Check if user already has guards - if so, skip passive scan
  const { count: guardCount } = await supabase
    .from('responsibilities')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .in('state', ['stable', 'scaling', 'under_converting'])
  
  if (guardCount && guardCount > 0) {
    return [] // User already has protection
  }
  
  // PHASE 7: Privacy safety - only detect patterns, never expose sensitive data
  const signals: RiskSignal[] = []
  
  // Detect recurring charges (pattern-based, no merchant names)
  // This would integrate with account connectors to detect subscription patterns
  // For now, we'll create a placeholder that would be filled by actual connector integration
  
  // Detect trial endings (based on account age and patterns)
  const { data: accountData } = await supabase
    .from('connector_accounts')
    .select('id, connector_type, created_at, metadata')
    .eq('user_id', userId)
    .is('deleted_at', null)
  
  if (accountData && accountData.length > 0) {
    // Check for accounts created recently (potential trials)
    const now = new Date()
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    
    for (const account of accountData) {
      const createdAt = new Date(account.created_at)
      if (createdAt >= sevenDaysAgo) {
        signals.push({
          id: `risk_${Date.now()}_${account.id}`,
          userId,
          type: 'trial_ending',
          confidence: 0.6, // Moderate confidence - pattern suggests trial
          description: 'A recent account connection suggests a trial period may be ending soon',
          detectedAt: new Date().toISOString(),
          metadata: {
            accountId: account.id,
            connectorType: account.connector_type,
          },
        })
      }
    }
    
    // Detect unused subscriptions (accounts with no recent activity)
    // This would require activity tracking - placeholder for now
    if (accountData.length > 2) {
      signals.push({
        id: `risk_${Date.now()}_unused`,
        userId,
        type: 'unused_subscription',
        confidence: 0.5,
        description: 'Multiple connected accounts detected - some may be unused',
        detectedAt: new Date().toISOString(),
      })
    }
  }
  
  // Save signals to database
  if (signals.length > 0) {
    const { error } = await supabase
      .from('risk_signals')
      .insert(signals.map(s => ({
        user_id: userId,
        type: s.type,
        confidence: s.confidence,
        description: s.description,
        detected_at: s.detectedAt,
        metadata: s.metadata || {},
      })))
    
    if (error) {
      console.error('Failed to save risk signals:', error)
    }
  }
  
  return signals
}

/**
 * Get unresolved risk signals for a user
 */
export async function getUnresolvedRiskSignals(userId: string): Promise<RiskSignal[]> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('risk_signals')
    .select('*')
    .eq('user_id', userId)
    .is('resolved_at', null)
    .order('detected_at', { ascending: false })
  
  if (error) {
    console.error('Failed to fetch risk signals:', error)
    return []
  }
  
  return (data || []).map((r: any) => ({
    id: r.id,
    userId: r.user_id,
    type: r.type as RiskSignalType,
    confidence: parseFloat(r.confidence),
    description: r.description,
    detectedAt: r.detected_at,
    metadata: r.metadata || {},
  }))
}

/**
 * Mark risk signal as resolved
 */
export async function resolveRiskSignal(signalId: string, userId: string): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('risk_signals')
    .update({ resolved_at: new Date().toISOString() })
    .eq('id', signalId)
    .eq('user_id', userId)
}
