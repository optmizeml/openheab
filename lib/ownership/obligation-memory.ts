/**
 * PERMANENT OWNERSHIP LAYER - Obligation Memory
 * 
 * PHASE 1: Automatically convert successful executions into obligations
 */

import { createClient } from '@/lib/supabase/server'

export interface Obligation {
  id: string
  userId: string
  title: string
  category: 'subscription' | 'payment' | 'account' | 'document' | 'renewal' | 'service'
  relatedDomain?: string
  recurrence?: 'monthly' | 'yearly' | 'irregular' | 'unknown'
  riskLevel: 'low' | 'medium' | 'high'
  lastHandledAt?: Date
  nextExpectedAt?: Date
  confidence: number
  source: 'execution' | 'discovery' | 'user_declared'
  goalId?: string
}

/**
 * Convert successful execution into obligation
 * Called after a successful execution that might repeat
 */
export async function createObligationFromExecution(
  userId: string,
  executionRun: {
    id: string
    goalId: string
    responsibilityId?: string
    intentText: string
    domain?: string
    terminal: string
    endedAt: Date
  }
): Promise<Obligation | null> {
  const supabase = await createClient()

  // Only create obligation for successful completions
  if (executionRun.terminal !== 'COMPLETE' && executionRun.terminal !== 'COMPLETE_WITH_PROOF') {
    return null
  }

  // Infer obligation details from execution
  const obligation = inferObligationFromExecution(executionRun)

  if (!obligation) {
    return null // Not a recurring obligation
  }

  // Check if obligation already exists
  const { data: existing } = await supabase
    .from('obligations')
    .select('id')
    .eq('user_id', userId)
    .eq('title', obligation.title)
    .eq('category', obligation.category)
    .single()

  if (existing) {
    // Update existing obligation
    const { data: updated } = await supabase
      .from('obligations')
      .update({
        last_handled_at: executionRun.endedAt.toISOString(),
        next_expected_at: calculateNextExpected(obligation.recurrence, executionRun.endedAt),
        confidence: Math.min(obligation.confidence + 0.1, 0.95), // Increase confidence
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.id)
      .select()
      .single()

    return updated ? mapToObligation(updated) : null
  }

  // Create new obligation
  const { data: created, error } = await supabase
    .from('obligations')
    .insert({
      user_id: userId,
      title: obligation.title,
      category: obligation.category,
      related_domain: obligation.relatedDomain,
      recurrence: obligation.recurrence,
      risk_level: obligation.riskLevel,
      last_handled_at: executionRun.endedAt.toISOString(),
      next_expected_at: calculateNextExpected(obligation.recurrence, executionRun.endedAt),
      confidence: obligation.confidence,
      source: 'execution',
      responsibility_id: executionRun.responsibilityId || null,
      goal_id: executionRun.goalId,
      metadata: {
        first_execution_id: executionRun.id,
      },
    })
    .select()
    .single()

  if (error || !created) {
    console.error('Failed to create obligation:', error)
    return null
  }

  return mapToObligation(created)
}

/**
 * Infer obligation details from execution
 */
function inferObligationFromExecution(
  execution: {
    intentText: string
    domain?: string
    terminal: string
  }
): Omit<Obligation, 'id' | 'userId' | 'lastHandledAt' | 'nextExpectedAt'> | null {
  const intent = execution.intentText.toLowerCase()
  const domain = execution.domain || ''

  // Subscription cancellations
  if (intent.includes('cancel') && intent.includes('subscription')) {
    return {
      title: `Cancel subscription on ${domain || 'service'}`,
      category: 'subscription',
      relatedDomain: domain || undefined,
      recurrence: 'monthly',
      riskLevel: 'high',
      confidence: 0.7,
      source: 'execution',
    }
  }

  // Invoice downloads
  if (intent.includes('download') && (intent.includes('invoice') || intent.includes('receipt'))) {
    return {
      title: `Download invoices from ${domain || 'service'}`,
      category: 'document',
      relatedDomain: domain || undefined,
      recurrence: 'monthly',
      riskLevel: 'medium',
      confidence: 0.8,
      source: 'execution',
    }
  }

  // Refund follow-ups
  if (intent.includes('refund') || intent.includes('follow up')) {
    return {
      title: `Follow up on refunds from ${domain || 'service'}`,
      category: 'payment',
      relatedDomain: domain || undefined,
      recurrence: 'irregular',
      riskLevel: 'high',
      confidence: 0.6,
      source: 'execution',
    }
  }

  // Billing corrections
  if (intent.includes('billing') && (intent.includes('correct') || intent.includes('fix'))) {
    return {
      title: `Check billing on ${domain || 'service'}`,
      category: 'payment',
      relatedDomain: domain || undefined,
      recurrence: 'monthly',
      riskLevel: 'high',
      confidence: 0.7,
      source: 'execution',
    }
  }

  // Renewal monitoring
  if (intent.includes('renewal') || intent.includes('renew')) {
    return {
      title: `Monitor renewals for ${domain || 'service'}`,
      category: 'renewal',
      relatedDomain: domain || undefined,
      recurrence: 'yearly',
      riskLevel: 'high',
      confidence: 0.8,
      source: 'execution',
    }
  }

  return null // Not a recurring obligation
}

/**
 * Calculate next expected date based on recurrence
 */
function calculateNextExpected(
  recurrence: Obligation['recurrence'],
  from: Date
): Date | undefined {
  if (!recurrence || recurrence === 'unknown' || recurrence === 'irregular') {
    return undefined
  }

  const next = new Date(from)

  switch (recurrence) {
    case 'monthly':
      next.setMonth(next.getMonth() + 1)
      break
    case 'yearly':
      next.setFullYear(next.getFullYear() + 1)
      break
  }

  return next
}

/**
 * Map database row to Obligation interface
 */
function mapToObligation(row: any): Obligation {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    category: row.category,
    relatedDomain: row.related_domain,
    recurrence: row.recurrence,
    riskLevel: row.risk_level,
    lastHandledAt: row.last_handled_at ? new Date(row.last_handled_at) : undefined,
    nextExpectedAt: row.next_expected_at ? new Date(row.next_expected_at) : undefined,
    confidence: row.confidence,
    source: row.source,
  }
}

/**
 * Get all obligations for a user
 */
export async function getUserObligations(userId: string): Promise<Obligation[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('obligations')
    .select('*')
    .eq('user_id', userId)
    .order('next_expected_at', { ascending: true })

  if (error || !data) {
    return []
  }

  return data.map(mapToObligation)
}
