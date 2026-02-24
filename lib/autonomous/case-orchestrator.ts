/**
 * UNIVERSAL LOGIN ORCHESTRATION — SECTION 5.1: Case Runner Orchestration
 * Acquire presence lock, execute ActionPlan hop-by-hop, record progress, switch strategies, release lock.
 */

import { createClient } from '@/lib/supabase/server'
import { acquirePresenceLock, releasePresenceLock } from './presence-locks'
import { getActionPlanByRunId, recordProgressSignal, shouldSwitchStrategy, handleAllStrategiesFailed } from './action-engine'
import { decideAccess } from './access-engine'
import { getDomainTier } from './skill-resolver'
import { getCaptchaProbability } from './captcha-avoidance'
import type { PersistentCase } from './types'

const MAX_HOPS_WITHOUT_PROGRESS = 5

/**
 * Run persistent case: acquire lock, decideAccess, execute plan hop-by-hop, record progress, switch strategies.
 */
export async function runPersistentCase(caseId: string, runId: string): Promise<{
  completed: boolean
  nextRetryAt?: Date
  needsUser?: boolean
}> {
  const supabase = await createClient()
  const { data: caseRow } = await supabase.from('persistent_cases').select('*').eq('id', caseId).single()
  if (!caseRow) throw new Error(`Case ${caseId} not found`)

  const caseRecord: PersistentCase = {
    id: caseRow.id,
    responsibilityId: caseRow.responsibility_id,
    goalId: caseRow.goal_id,
    runId: caseRow.run_id,
    targetState: caseRow.target_state ?? {},
    currentState: caseRow.current_state ?? {},
    status: caseRow.status,
    nextRetryAt: caseRow.next_retry_at ? new Date(caseRow.next_retry_at) : undefined,
    confidence: parseFloat(caseRow.confidence ?? 0),
    lastAttemptId: caseRow.last_attempt_id,
    createdAt: new Date(caseRow.created_at),
    updatedAt: new Date(caseRow.updated_at),
  }

  const targetState = caseRecord.targetState as Record<string, unknown>
  const domain = (targetState.domain as string) ?? (targetState.primaryDomain as string) ?? ''
  const userId = await getUserIdForCase(caseRecord)
  if (!userId) throw new Error(`Case ${caseId}: no user_id`)

  const presenceId = await getPresenceIdForCase(caseRecord, userId, domain)
  if (presenceId) {
    const acquired = await acquirePresenceLock(presenceId, runId)
    if (!acquired) {
      return { completed: false, nextRetryAt: new Date(Date.now() + 5 * 60 * 1000) }
    }
  }

  try {
    const plan = await getActionPlanByRunId(runId)
    if (!plan) throw new Error(`No action plan for run ${runId}`)

    const accessDecision = await decideAccess(userId, domain, runId)
    if (accessDecision.presenceLockedByOther) {
      return { completed: false, nextRetryAt: new Date(Date.now() + 5 * 60 * 1000) }
    }

    let hopsWithoutProgress = 0
    const attemptedStrategies: string[] = []

    for (const strategy of plan.strategies) {
      attemptedStrategies.push(strategy.type)
      const progress = await executeStrategyHop(plan, strategy, domain, runId)
      if (progress) {
        await recordProgressSignal(plan.id, 'element_confidence', { strategy: strategy.type, progress: true })
        hopsWithoutProgress = 0
      } else {
        hopsWithoutProgress++
        await recordProgressSignal(plan.id, 'element_confidence', { strategy: strategy.type, progress: false })
      }

      if (shouldSwitchStrategy(plan, attemptedStrategies, hopsWithoutProgress)) {
        continue
      }

      if (progress) {
        return { completed: true }
      }
    }

    const allFailed = await handleAllStrategiesFailed(plan.persistentCaseId, plan.id)
    if (allFailed === 'escalate') {
      return { completed: false, needsUser: true }
    }

    const nextRetryAt = await computeRetryWindow(domain, caseRecord)
    return { completed: false, nextRetryAt }
  } finally {
    if (presenceId) {
      await releasePresenceLock(presenceId, runId)
    }
  }
}

async function executeStrategyHop(
  plan: import('./types').ActionPlan,
  strategy: import('./types').ActionStrategy,
  domain: string,
  runId: string
): Promise<boolean> {
  try {
    const { browserOperator } = await import('@/lib/executeos/browser-operator')
    const snapshot = await browserOperator.snapshot()
    const elements = (snapshot as any)?.elements ?? []

    if (strategy.type === 'direct_navigation') {
      const targetUrl = (plan.expectedStateChange as any)?.targetUrl
      if (targetUrl) {
        await browserOperator.navigate(targetUrl, { waitFor: 'networkidle', timeout: 10000 })
        await new Promise((resolve) => setTimeout(resolve, 2000))
        return true
      }
    }

    return false
  } catch {
    return false
  }
}

async function computeRetryWindow(domain: string, caseRecord: PersistentCase): Promise<Date> {
  const authFamilyKey = (await import('./access-engine')).normalizeDomainToAuthFamily(domain)
  const domainTier = await getDomainTier(authFamilyKey, (caseRecord.targetState as any)?.goalType ?? 'custom')
  const captchaProb = await getCaptchaProbability(domain, 'login')

  let delayMs = 5 * 60 * 1000
  if (domainTier === 'good') {
    delayMs = captchaProb > 0.3 ? 30 * 60 * 1000 : 5 * 60 * 1000
  } else if (domainTier === 'degraded') {
    delayMs = 30 * 60 * 1000
  } else {
    delayMs = 2 * 60 * 60 * 1000
  }

  return new Date(Date.now() + delayMs)
}

async function getUserIdForCase(caseRecord: PersistentCase): Promise<string | null> {
  const supabase = await createClient()
  if (caseRecord.goalId) {
    const { data: g } = await supabase.from('goals').select('user_id').eq('id', caseRecord.goalId).single()
    return (g as any)?.user_id ?? null
  }
  if (caseRecord.responsibilityId) {
    const { data: r } = await supabase.from('responsibilities').select('user_id').eq('id', caseRecord.responsibilityId).single()
    return (r as any)?.user_id ?? null
  }
  return null
}

async function getPresenceIdForCase(caseRecord: PersistentCase, userId: string, domain: string): Promise<string | null> {
  if (!domain) return null
  try {
    const { getOrCreateIdentityPresence } = await import('./identity-presence')
    const { normalizeDomainToAuthFamily } = await import('./access-engine')
    const authFamilyKey = normalizeDomainToAuthFamily(domain)
    const presence = await getOrCreateIdentityPresence(userId, authFamilyKey, domain)
    return presence.id
  } catch {
    return null
  }
}
