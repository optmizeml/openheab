/**
 * ZERO-TOUCH IDENTITY & ACCESS CONTINUITY — PART 7: Recovery Escalation Ladder
 * If access breaks: silent renewal → alternate entry → delayed retry → notify user → guided reconnect.
 * Never immediately ask user to reconnect.
 */

import { createClient } from '@/lib/supabase/server'
import type { IdentityPresence, AccessRecoveryAttempt, RecoveryAttemptType } from './types'
import { refreshSessionProactively } from './session-renewal'
import { getRelatedDomainsForAuthFamily } from './access-engine'
import { recordAccessEvent } from './access-events'

const ESCALATION_DELAYS_MS = [0, 5 * 60 * 1000, 30 * 60 * 1000, 2 * 60 * 60 * 1000, 24 * 60 * 60 * 1000]

/**
 * Attempt silent renewal (level 1).
 */
async function attemptSilentRenewal(presence: IdentityPresence): Promise<boolean> {
  return await refreshSessionProactively(presence)
}

/**
 * Try alternate entry point (level 2).
 */
async function attemptAlternateEntry(presence: IdentityPresence): Promise<boolean> {
  const relatedDomains = getRelatedDomainsForAuthFamily(presence.authFamilyKey)
  const alternates = relatedDomains.filter((d) => d !== presence.primaryDomain)

  for (const domain of alternates.slice(0, 3)) {
    try {
      const { browserOperator } = await import('@/lib/executeos/browser-operator')
      await browserOperator.navigate(`https://${domain}`, { waitFor: 'networkidle', timeout: 10000 })
      await new Promise((resolve) => setTimeout(resolve, 2000))
      return true
    } catch {
      continue
    }
  }
  return false
}

/**
 * Delayed retry window (level 3).
 */
async function attemptDelayedRetry(presence: IdentityPresence, delayMs: number): Promise<boolean> {
  await new Promise((resolve) => setTimeout(resolve, delayMs))
  return await attemptSilentRenewal(presence)
}

/**
 * Notify user for quick approval (level 4).
 */
async function notifyUserForApproval(presence: IdentityPresence): Promise<boolean> {
  const supabase = await createClient()
  const { data: user } = await supabase.from('users').select('id').eq('id', presence.userId).single()
  if (!user) return false

  try {
    const { createOperationItem } = await import('@/lib/inbox/operation-item')
    const orgId = await getOrgIdForUser(presence.userId)
    if (!orgId) return false

    await createOperationItem(orgId, {
      source: 'executionos',
      category: 'account',
      summary: `Quick approval needed: ${presence.primaryDomain} access`,
      details: {
        description: `ExecutionOS needs a quick approval to maintain access to ${presence.primaryDomain}. This should only take a moment.`,
        actionUrl: `/account/approve-access?presenceId=${presence.id}`,
      },
    })
    return true
  } catch {
    return false
  }
}

/**
 * Guided reconnect (level 5).
 */
async function attemptGuidedReconnect(presence: IdentityPresence): Promise<boolean> {
  const supabase = await createClient()
  const { data: user } = await supabase.from('users').select('id').eq('id', presence.userId).single()
  if (!user) return false

  try {
    const { createOperationItem } = await import('@/lib/inbox/operation-item')
    const orgId = await getOrgIdForUser(presence.userId)
    if (!orgId) return false

    await createOperationItem(orgId, {
      source: 'executionos',
      category: 'account',
      summary: `Reconnect required: ${presence.primaryDomain}`,
      details: {
        description: `ExecutionOS needs to reconnect to ${presence.primaryDomain}. Please follow the guided steps.`,
        actionUrl: `/account/reconnect?presenceId=${presence.id}`,
      },
    })
    return true
  } catch {
    return false
  }
}

async function getOrgIdForUser(userId: string): Promise<string | null> {
  const supabase = await createClient()
  const { data } = await supabase.from('organizations').select('id').eq('owner_id', userId).limit(1).single()
  return (data as any)?.id ?? null
}

/**
 * Execute recovery escalation ladder. Never immediately ask user.
 */
export async function executeRecoveryLadder(
  presence: IdentityPresence
): Promise<AccessRecoveryAttempt[]> {
  const supabase = await createClient()
  const attempts: AccessRecoveryAttempt[] = []

  const escalationSteps: Array<{ level: number; type: RecoveryAttemptType; fn: () => Promise<boolean> }> = [
    { level: 1, type: 'silent_renewal', fn: () => attemptSilentRenewal(presence) },
    { level: 2, type: 'alternate_entry', fn: () => attemptAlternateEntry(presence) },
    { level: 3, type: 'delayed_retry', fn: () => attemptDelayedRetry(presence, ESCALATION_DELAYS_MS[2]) },
    { level: 4, type: 'user_notify', fn: () => notifyUserForApproval(presence) },
    { level: 5, type: 'guided_reconnect', fn: () => attemptGuidedReconnect(presence) },
  ]

  for (const step of escalationSteps) {
    const delay = ESCALATION_DELAYS_MS[step.level - 1] ?? 0
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay))
    }

    await recordAccessEvent({
      presenceId: presence.id,
      domain: presence.primaryDomain,
      eventType: 'recovery_step_started',
      detail: { level: step.level, attemptType: step.type },
    })

    let succeeded = false
    let errorCode: string | undefined

    try {
      succeeded = await step.fn()
    } catch (e: any) {
      errorCode = e.message || 'unknown_error'
    }

    await recordAccessEvent({
      presenceId: presence.id,
      domain: presence.primaryDomain,
      eventType: succeeded ? 'recovery_step_succeeded' : 'recovery_step_failed',
      detail: { level: step.level, attemptType: step.type, errorCode },
    })
    if (step.type === 'user_notify' || step.type === 'guided_reconnect') {
      await recordAccessEvent({
        presenceId: presence.id,
        domain: presence.primaryDomain,
        eventType: 'ask_user_triggered',
        detail: { step: step.type },
      })
    }

    const { data: attempt } = await supabase
      .from('access_recovery_attempts')
      .insert({
        presence_id: presence.id,
        escalation_level: step.level,
        attempt_type: step.type,
        succeeded,
        error_code: errorCode,
      })
      .select()
      .single()

    attempts.push(mapRecoveryAttempt(attempt!))

    if (succeeded) break
  }

  return attempts
}

function mapRecoveryAttempt(row: any): AccessRecoveryAttempt {
  return {
    id: row.id,
    presenceId: row.presence_id,
    escalationLevel: row.escalation_level,
    attemptType: row.attempt_type,
    succeeded: row.succeeded,
    errorCode: row.error_code,
    attemptedAt: new Date(row.attempted_at),
    createdAt: new Date(row.created_at),
  }
}
