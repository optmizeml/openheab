/**
 * OPERATOR CORE PERFECTION — Policy Brain integration
 * Before support_contact escalation or irreversible steps: call DecisionEngine.
 * If ask_user => create operation item + needs_you, keep case open and scheduled.
 */

import { createClient } from '@/lib/supabase/server'
import type { PersistentCase } from './types'

export interface PolicyCheckResult {
  allowed: boolean
  operationItemId?: string
  needsYou?: boolean
}

/**
 * Before support_contact or irreversible action in case retry: run policy decision.
 */
export async function checkPolicyBeforeEscalation(
  persistentCase: PersistentCase,
  escalationType: string
): Promise<boolean> {
  try {
    const { makeDecision } = await import('@/lib/policy/decision-engine')
    const userId = await getUserIdForCase(persistentCase)
    if (!userId) return true

    const decision = await makeDecision({
      userId,
      category: 'subscriptions',
      domain: (persistentCase.targetState as any)?.domain ?? '',
      actionType: escalationType,
      riskLevel: 'medium',
      confidence: persistentCase.confidence >= 0.8 ? 'certain' : persistentCase.confidence >= 0.5 ? 'very_likely' : 'needs_review',
      reversible: false,
    })

    if (decision.decision === 'ask_user') {
      await createOperationItemForCase(persistentCase, escalationType)
      await scheduleNextRetryForCase(persistentCase.id, 24 * 60 * 60 * 1000)
      return false
    }
    if (decision.decision === 'do_not_execute') return false
    return true
  } catch {
    return true
  }
}

async function getUserIdForCase(persistentCase: PersistentCase): Promise<string | null> {
  const supabase = await createClient()
  if (persistentCase.goalId) {
    const { data: g } = await supabase.from('goals').select('user_id').eq('id', persistentCase.goalId).single()
    return g?.user_id ?? null
  }
  if (persistentCase.responsibilityId) {
    const { data: r } = await supabase.from('responsibilities').select('user_id').eq('id', persistentCase.responsibilityId).single()
    return r?.user_id ?? null
  }
  return null
}

async function createOperationItemForCase(
  persistentCase: PersistentCase,
  escalationType: string
): Promise<void> {
  try {
    const supabase = await createClient()
    const { data: resp } = await supabase
      .from('responsibilities')
      .select('user_id')
      .eq('id', persistentCase.responsibilityId)
      .single()
    const orgId = await getOrgIdForUser((resp as any)?.user_id)
    if (!orgId) return
    const { createOperationItem } = await import('@/lib/inbox/operation-item')
    await createOperationItem(orgId, {
      source: 'executionos',
      category: 'account',
      summary: `Case needs your input: ${escalationType}`,
      details: { persistentCaseId: persistentCase.id, escalationType },
      priority: 'medium',
      handledBy: 'human',
    })
  } catch (e) {
    console.warn('Failed to create operation item for case:', e)
  }
}

async function getOrgIdForUser(userId: string | undefined): Promise<string | null> {
  if (!userId) return null
  const supabase = await createClient()
  const { data } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', userId)
    .limit(1)
    .single()
  return (data as any)?.organization_id ?? null
}

async function scheduleNextRetryForCase(caseId: string, delayMs: number): Promise<void> {
  const supabase = await createClient()
  const next = new Date(Date.now() + delayMs)
  await supabase
    .from('persistent_cases')
    .update({ next_retry_at: next.toISOString(), updated_at: new Date().toISOString() })
    .eq('id', caseId)
}
