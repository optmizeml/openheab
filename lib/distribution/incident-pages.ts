/**
 * PHASE 1: Shareable Incident Pages
 * 
 * When a high-impact outcome happens, create a public incident page
 * No personal data, no merchant names, no amounts
 */

import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'

export type PreventedCategory =
  | 'billing_issue'
  | 'subscription_renewal'
  | 'refund_problem'
  | 'duplicate_charge'
  | 'price_increase'
  | 'unused_subscription'

export interface IncidentPage {
  id: string
  runId: string
  userId: string
  outcomeType: string
  generalizedDescription: string
  proofType: string
  preventedCategory: PreventedCategory
  publicToken: string
  createdAt: string
  viewCount: number
  shareCount: number
  acquiredUsers: number
}

/**
 * Create incident page from successful protection
 */
export async function createIncidentPage(
  runId: string,
  userId: string,
  outcomeType: string,
  preventedCategory: PreventedCategory
): Promise<IncidentPage | null> {
  const supabase = await createClient()
  
  // Only create for high-impact outcomes (COMPLETE_WITH_PROOF)
  const { data: run } = await supabase
    .from('execution_runs')
    .select('metadata, goals!inner(intent_text)')
    .eq('id', runId)
    .single()
  
  if (!run) {
    return null
  }
  
  const metadata = (run.metadata || {}) as Record<string, unknown>
  if (metadata.terminal !== 'COMPLETE_WITH_PROOF') {
    return null // Only high-impact outcomes
  }
  
  // Generate generalized description (no personal data)
  const goal = (run as any).goals
  const generalizedDescription = generateGeneralizedDescription(
    preventedCategory,
    goal?.intent_text || ''
  )
  
  // Generate public token
  const publicToken = generatePublicToken()
  
  // Create incident page
  const { data: incident, error } = await supabase
    .from('incident_pages')
    .insert({
      run_id: runId,
      user_id: userId,
      outcome_type: outcomeType,
      generalized_description: generalizedDescription,
      proof_type: 'verified',
      prevented_category: preventedCategory,
      public_token: publicToken,
    })
    .select()
    .single()
  
  if (error || !incident) {
    console.error('Failed to create incident page:', error)
    return null
  }
  
  return {
    id: incident.id,
    runId: incident.run_id,
    userId: incident.user_id,
    outcomeType: incident.outcome_type,
    generalizedDescription: incident.generalized_description,
    proofType: incident.proof_type,
    preventedCategory: incident.prevented_category as PreventedCategory,
    publicToken: incident.public_token,
    createdAt: incident.created_at,
    viewCount: incident.view_count || 0,
    shareCount: incident.share_count || 0,
    acquiredUsers: incident.acquired_users || 0,
  }
}

/**
 * Generate generalized description (no personal data)
 */
function generateGeneralizedDescription(
  category: PreventedCategory,
  intentText: string
): string {
  const descriptions: Record<PreventedCategory, string> = {
    'subscription_renewal': 'A recurring subscription would have renewed tomorrow. It was stopped before billing.',
    'billing_issue': 'An unexpected charge was detected and prevented automatically.',
    'refund_problem': 'A refund request that failed was automatically recovered.',
    'duplicate_charge': 'A duplicate charge was detected and prevented.',
    'price_increase': 'An unexpected price increase was detected and handled.',
    'unused_subscription': 'An unused subscription was identified and canceled before the next billing cycle.',
  }
  
  return descriptions[category] || 'A potential issue was detected and handled automatically.'
}

/**
 * Generate public token
 */
function generatePublicToken(): string {
  return crypto.randomBytes(16).toString('hex')
}

/**
 * Get incident page by token
 */
export async function getIncidentPageByToken(token: string): Promise<IncidentPage | null> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from('incident_pages')
    .select('*')
    .eq('public_token', token)
    .single()
  
  if (error || !data) {
    return null
  }
  
  // Increment view count
  await supabase
    .from('incident_pages')
    .update({ view_count: (data.view_count || 0) + 1 })
    .eq('id', data.id)
  
  return {
    id: data.id,
    runId: data.run_id,
    userId: data.user_id,
    outcomeType: data.outcome_type,
    generalizedDescription: data.generalized_description,
    proofType: data.proof_type,
    preventedCategory: data.prevented_category as PreventedCategory,
    publicToken: data.public_token,
    createdAt: data.created_at,
    viewCount: (data.view_count || 0) + 1,
    shareCount: data.share_count || 0,
    acquiredUsers: data.acquired_users || 0,
  }
}

/**
 * Track share
 */
export async function trackIncidentShare(token: string): Promise<void> {
  const supabase = await createClient()
  
  const { data } = await supabase
    .from('incident_pages')
    .select('share_count')
    .eq('public_token', token)
    .single()
  
  if (data) {
    await supabase
      .from('incident_pages')
      .update({ share_count: (data.share_count || 0) + 1 })
      .eq('public_token', token)
  }
}
