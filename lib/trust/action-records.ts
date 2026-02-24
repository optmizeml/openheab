/**
 * TRUST INFRASTRUCTURE LAYER - Action Records
 * 
 * PHASE 1: Action Safety Contract
 * Every real-world change creates an ActionRecord with reversibility info
 */

import { createClient } from '@/lib/supabase/server'

export interface ActionRecord {
  id: string
  runId: string
  userId: string
  goalId?: string
  domain: string
  actionType: string
  actionDescription: string
  reversible: boolean
  reversalMethod?: 'browser_path' | 'email' | 'support' | 'api' | 'none'
  reversalPath?: string
  reversalWindowMinutes?: number
  performedAt: Date
  verifiedAt?: Date
  reversalAttemptedAt?: Date
  reversalSucceededAt?: Date
  confidenceLevel: 'certain' | 'very_likely' | 'needs_review'
  proofJson?: Record<string, unknown>
}

/**
 * Determine if an action is reversible and how
 */
export function determineReversibility(
  actionType: string,
  domain: string,
  context?: Record<string, unknown>
): {
  reversible: boolean
  reversalMethod?: 'browser_path' | 'email' | 'support' | 'api' | 'none'
  reversalPath?: string
  reversalWindowMinutes?: number
} {
  const actionLower = actionType.toLowerCase()

  // Subscription cancellations - reversible via account page
  if (actionLower.includes('cancel') && actionLower.includes('subscription')) {
    return {
      reversible: true,
      reversalMethod: 'browser_path',
      reversalPath: `/${domain}/account/subscriptions` || `/${domain}/account/billing`,
      reversalWindowMinutes: 60 * 24, // 24 hours typically
    }
  }

  // Email sends - irreversible
  if (actionLower.includes('send') && actionLower.includes('email')) {
    return {
      reversible: false,
      reversalMethod: 'none',
    }
  }

  // Form submissions - reversible via support/contact
  if (actionLower.includes('submit') || actionLower.includes('form')) {
    return {
      reversible: true,
      reversalMethod: 'support',
      reversalPath: `Contact ${domain} support to reverse this action`,
      reversalWindowMinutes: 60 * 48, // 48 hours
    }
  }

  // Downloads - no change (not reversible, but no action needed)
  if (actionLower.includes('download')) {
    return {
      reversible: false,
      reversalMethod: 'none',
    }
  }

  // Payment/charge actions - reversible via support
  if (actionLower.includes('charge') || actionLower.includes('payment') || actionLower.includes('refund')) {
    return {
      reversible: true,
      reversalMethod: 'support',
      reversalPath: `Contact ${domain} support`,
      reversalWindowMinutes: 60 * 24, // 24 hours
    }
  }

  // Account changes - reversible via account page
  if (actionLower.includes('account') && (actionLower.includes('change') || actionLower.includes('update'))) {
    return {
      reversible: true,
      reversalMethod: 'browser_path',
      reversalPath: `/${domain}/account/settings`,
      reversalWindowMinutes: 60 * 12, // 12 hours
    }
  }

  // Default: not reversible
  return {
    reversible: false,
    reversalMethod: 'none',
  }
}

/**
 * Create action record for a real-world change
 */
export async function createActionRecord(
  runId: string,
  userId: string,
  action: {
    goalId?: string
    domain: string
    actionType: string
    actionDescription: string
    confidenceLevel?: 'certain' | 'very_likely' | 'needs_review'
    proofJson?: Record<string, unknown>
    context?: Record<string, unknown>
  }
): Promise<ActionRecord> {
  const supabase = await createClient()

  const reversibility = determineReversibility(action.actionType, action.domain, action.context)

  const { data, error } = await supabase
    .from('action_records')
    .insert({
      run_id: runId,
      user_id: userId,
      goal_id: action.goalId || null,
      domain: action.domain,
      action_type: action.actionType,
      action_description: action.actionDescription,
      reversible: reversibility.reversible,
      reversal_method: reversibility.reversalMethod || null,
      reversal_path: reversibility.reversalPath || null,
      reversal_window_minutes: reversibility.reversalWindowMinutes || null,
      confidence_level: action.confidenceLevel || 'needs_review',
      proof_json: action.proofJson || {},
      performed_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (error || !data) {
    throw new Error(`Failed to create action record: ${error?.message}`)
  }

  // Create accountability log entry (immutable)
  await supabase
    .from('accountability_log')
    .insert({
      user_id: userId,
      action_record_id: data.id,
      change_description: action.actionDescription,
      verification_status: 'pending',
      reversibility_status: reversibility.reversible ? 'reversible' : 'irreversible',
      proof_available: !!action.proofJson && Object.keys(action.proofJson).length > 0,
    })

  return mapToActionRecord(data)
}

/**
 * Mark action as verified
 */
export async function verifyAction(
  actionRecordId: string,
  proofJson?: Record<string, unknown>
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('action_records')
    .update({
      verified_at: new Date().toISOString(),
      proof_json: proofJson || {},
    })
    .eq('id', actionRecordId)

  // Update accountability log
  await supabase
    .from('accountability_log')
    .update({
      verification_status: 'verified',
      proof_available: !!proofJson && Object.keys(proofJson).length > 0,
    })
    .eq('action_record_id', actionRecordId)
}

/**
 * Attempt to reverse an action
 */
export async function attemptReversal(
  actionRecordId: string,
  userId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()

  const { data: action } = await supabase
    .from('action_records')
    .select('*')
    .eq('id', actionRecordId)
    .eq('user_id', userId)
    .single()

  if (!action) {
    return { success: false, error: 'Action record not found' }
  }

  if (!action.reversible) {
    return { success: false, error: 'Action is not reversible' }
  }

  // Check if reversal window has expired
  if (action.reversal_window_minutes) {
    const performedAt = new Date(action.performed_at)
    const expirationTime = new Date(performedAt.getTime() + action.reversal_window_minutes * 60 * 1000)
    
    if (new Date() > expirationTime) {
      return { success: false, error: 'Reversal window has expired' }
    }
  }

  // Mark reversal as attempted
  await supabase
    .from('action_records')
    .update({
      reversal_attempted_at: new Date().toISOString(),
    })
    .eq('id', actionRecordId)

  // Execute reversal based on method
  // This would trigger the actual reversal execution
  // For now, we'll mark it as attempted and let the execution engine handle it

  return { success: true }
}

/**
 * Get reversible actions for a user within undo window
 */
export async function getReversibleActions(
  userId: string,
  limit: number = 10
): Promise<ActionRecord[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('action_records')
    .select('*')
    .eq('user_id', userId)
    .eq('reversible', true)
    .is('reversal_attempted_at', null)
    .order('performed_at', { ascending: false })
    .limit(limit)

  if (error || !data) {
    return []
  }

  // Filter to only those within reversal window
  const now = new Date()
  return data
    .filter((record) => {
      if (!record.reversal_window_minutes) return true
      const performedAt = new Date(record.performed_at)
      const expirationTime = new Date(performedAt.getTime() + record.reversal_window_minutes * 60 * 1000)
      return now <= expirationTime
    })
    .map(mapToActionRecord)
}

/**
 * Map database row to ActionRecord interface
 */
function mapToActionRecord(row: any): ActionRecord {
  return {
    id: row.id,
    runId: row.run_id,
    userId: row.user_id,
    goalId: row.goal_id,
    domain: row.domain,
    actionType: row.action_type,
    actionDescription: row.action_description,
    reversible: row.reversible,
    reversalMethod: row.reversal_method,
    reversalPath: row.reversal_path,
    reversalWindowMinutes: row.reversal_window_minutes,
    performedAt: new Date(row.performed_at),
    verifiedAt: row.verified_at ? new Date(row.verified_at) : undefined,
    reversalAttemptedAt: row.reversal_attempted_at ? new Date(row.reversal_attempted_at) : undefined,
    reversalSucceededAt: row.reversal_succeeded_at ? new Date(row.reversal_succeeded_at) : undefined,
    confidenceLevel: row.confidence_level,
    proofJson: row.proof_json as Record<string, unknown> | undefined,
  }
}
