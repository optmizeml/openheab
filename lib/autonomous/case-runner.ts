/**
 * OPERATOR CORE PERFECTION — CaseRunner (autonomous retries)
 * CRON executes retries: get cases due → choose next ladder step → create goal+run (source=case_retry) → enqueue.
 * PersistentCases produce autonomous attempts without user submission.
 */

import { createClient } from '@/lib/supabase/server'
import { getCasesDueForRetry } from './recovery-engine'
import { generateActionPlan } from './action-engine'
import type { PersistentCase } from './types'
import type { EscalationType } from './types'

const RETRY_LADDER: EscalationType[] = [
  'retry_immediate',
  'retry_delayed',
  'alternate_path',
  'support_contact',
  'scheduled_recheck',
  'future_event_verification',
]

export interface RunCaseRetriesResult {
  processed: number
  enqueued: number
  errors: string[]
}

/**
 * Get next retry ladder step for a case (first not yet used).
 */
export async function getNextRetryStepForCase(caseId: string): Promise<EscalationType | null> {
  const supabase = await createClient()
  const { data: escalations } = await supabase
    .from('case_escalations')
    .select('escalation_type')
    .eq('persistent_case_id', caseId)
  const used = new Set((escalations ?? []).map((e: any) => e.escalation_type))
  return RETRY_LADDER.find((e) => !used.has(e)) ?? null
}

/**
 * Run case retries: for each case due, create internal goal+run (source=case_retry), enqueue pipeline.
 */
export async function runCaseRetries(limit: number = 20): Promise<RunCaseRetriesResult> {
  const result: RunCaseRetriesResult = { processed: 0, enqueued: 0, errors: [] }
  const cases = await getCasesDueForRetry(limit)
  const supabase = await createClient()

  for (const persistentCase of cases) {
    result.processed++
    try {
      const userId = await getUserIdForCase(persistentCase)
      if (!userId) {
        result.errors.push(`Case ${persistentCase.id}: no user_id`)
        continue
      }

      const nextStep = await getNextRetryStepForCase(persistentCase.id)
      if (!nextStep || nextStep === 'support_contact') {
        const { checkPolicyBeforeEscalation } = await import('./policy-integration')
        const allowed = await checkPolicyBeforeEscalation(persistentCase, 'support_contact')
        if (!allowed && nextStep === 'support_contact') {
          await scheduleNextRetry(supabase, persistentCase.id, 24 * 60 * 60 * 1000)
          continue
        }
      }

      const { goalType, input, intentText } = inferGoalFromCase(persistentCase)
      const { resolveSkillForGoal } = await import('./skill-resolver')
      const { skill, useSkillFirst } = await resolveSkillForGoal(userId, goalType, persistentCase.targetState as Record<string, unknown>)
      const strategyHints = useSkillFirst && skill?.skillJson?.recovery?.length
        ? (skill.skillJson.recovery.map((r: any) => r.step).filter(Boolean) as import('./types').ActionStrategyType[])
        : strategyHintsForStep(nextStep ?? 'retry_immediate')
      const { executeGoal } = await import('@/lib/executeos/engine')
      const execResult = await executeGoal(userId, goalType as any, input)

      await supabase
        .from('execution_runs')
        .update({
          metadata: {
            source: 'case_retry',
            persistentCaseId: persistentCase.id,
            retryStep: nextStep ?? 'retry_immediate',
            ...(skill?.id && { skillId: skill.id }),
          },
        })
        .eq('id', execResult.runId)

      await supabase
        .from('persistent_cases')
        .update({
          status: 'attempting',
          run_id: execResult.runId,
          next_retry_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', persistentCase.id)

      const plan = await generateActionPlan({
        runId: execResult.runId,
        goalId: execResult.goalId,
        responsibilityId: persistentCase.responsibilityId,
        persistentCaseId: persistentCase.id,
        goal: intentText,
        expectedStateChange: persistentCase.targetState as Record<string, unknown>,
        reversible: false,
        strategyHints,
      })

      await supabase.from('case_attempts').insert({
        persistent_case_id: persistentCase.id,
        run_id: execResult.runId,
        strategy_used: nextStep ?? 'retry_immediate',
        outcome: 'progress',
        details: { planId: plan.id, strategyType: nextStep, source: 'case_retry' },
      })

      result.enqueued++
    } catch (err) {
      result.errors.push(`Case ${persistentCase.id}: ${(err as Error).message}`)
      await scheduleNextRetry(supabase, persistentCase.id, 60 * 60 * 1000)
    }
  }

  return result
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

function inferGoalFromCase(persistentCase: PersistentCase): {
  goalType: string
  input: Record<string, unknown>
  intentText: string
} {
  const target = persistentCase.targetState as Record<string, unknown>
  const goalType = (target.goalType as string) ?? (target.type as string) ?? 'CUSTOM_EXECUTION'
  const intentText = (target.intentText as string) ?? (target.intent as string) ?? 'Retry: resolve case'
  const input: Record<string, unknown> = {
    ...target,
    intentText,
    intent: intentText,
  }
  return { goalType, input, intentText }
}

function strategyHintsForStep(step: EscalationType): import('./types').ActionStrategyType[] {
  switch (step) {
    case 'alternate_path':
      return ['historical_path', 'site_search', 'settings_search', 'direct_navigation']
    case 'support_contact':
      return ['support_contact', 'direct_navigation']
    default:
      return ['direct_navigation', 'historical_path', 'settings_search', 'site_search', 'url_guess']
  }
}

async function scheduleNextRetry(
  supabase: Awaited<ReturnType<typeof createClient>>,
  caseId: string,
  delayMs: number
): Promise<void> {
  const next = new Date(Date.now() + delayMs)
  await supabase
    .from('persistent_cases')
    .update({ next_retry_at: next.toISOString(), updated_at: new Date().toISOString() })
    .eq('id', caseId)
}
