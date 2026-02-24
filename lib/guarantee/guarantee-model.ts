/**
 * GUARANTEE SYSTEM - Guarantee Model
 * 
 * PHASE 1: Core guarantee entity and operations
 */

import { createClient } from '@/lib/supabase/server'

export type GuaranteeType = 
  | 'subscription_protection'
  | 'invoice_collection'
  | 'refund_follow_up'
  | 'price_monitoring'
  | 'account_security'
  | 'trial_management'
  | 'billing_correction'
  | 'support_ticket_tracking'
  | 'custom'

export type GuaranteeStatus = 'active' | 'watching' | 'degraded' | 'broken'

export interface Guarantee {
  id: string
  userId: string
  type: GuaranteeType
  description: string
  scope: string
  confidence: number // 0-1
  status: GuaranteeStatus
  lastMaintainedAt: Date
  nextCheckAt: Date
  createdAt: Date
  updatedAt: Date
  metadata: Record<string, any>
}

/**
 * Create a new guarantee
 */
export async function createGuarantee(
  userId: string,
  guarantee: {
    type: GuaranteeType
    description: string
    scope: string
    confidence?: number
    metadata?: Record<string, any>
  }
): Promise<Guarantee> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('guarantees')
    .insert({
      user_id: userId,
      type: guarantee.type,
      description: guarantee.description,
      scope: guarantee.scope,
      confidence: guarantee.confidence || 0.5,
      status: 'active',
      last_maintained_at: new Date().toISOString(),
      next_check_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(), // Check in 1 day
      metadata: guarantee.metadata || {},
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create guarantee: ${error.message}`)
  }

  return mapToGuarantee(data)
}

/**
 * Get all guarantees for a user
 */
export async function getUserGuarantees(userId: string): Promise<Guarantee[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('guarantees')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(`Failed to get guarantees: ${error.message}`)
  }

  return (data || []).map(mapToGuarantee)
}

/**
 * Get guarantee by ID
 */
export async function getGuarantee(guaranteeId: string): Promise<Guarantee | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('guarantees')
    .select('*')
    .eq('id', guaranteeId)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      return null // Not found
    }
    throw new Error(`Failed to get guarantee: ${error.message}`)
  }

  return mapToGuarantee(data)
}

/**
 * Update guarantee status
 */
export async function updateGuaranteeStatus(
  guaranteeId: string,
  status: GuaranteeStatus,
  nextCheckAt?: Date
): Promise<void> {
  const supabase = await createClient()

  const update: any = {
    status,
    last_maintained_at: new Date().toISOString(),
  }

  if (nextCheckAt) {
    update.next_check_at = nextCheckAt.toISOString()
  }

  const { error } = await supabase
    .from('guarantees')
    .update(update)
    .eq('id', guaranteeId)

  if (error) {
    throw new Error(`Failed to update guarantee status: ${error.message}`)
  }
}

/**
 * Update guarantee confidence
 */
export async function updateGuaranteeConfidence(
  guaranteeId: string,
  confidence: number
): Promise<void> {
  const supabase = await createClient()

  const { error } = await supabase
    .from('guarantees')
    .update({
      confidence: Math.max(0, Math.min(1, confidence)),
      updated_at: new Date().toISOString(),
    })
    .eq('id', guaranteeId)

  if (error) {
    throw new Error(`Failed to update guarantee confidence: ${error.message}`)
  }
}

// Helper functions

function mapToGuarantee(row: any): Guarantee {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    description: row.description,
    scope: row.scope,
    confidence: parseFloat(row.confidence),
    status: row.status,
    lastMaintainedAt: new Date(row.last_maintained_at),
    nextCheckAt: new Date(row.next_check_at),
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
    metadata: row.metadata || {},
  }
}
