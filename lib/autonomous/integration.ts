/**
 * AUTONOMOUS OPERATOR CORE — Integration with execution layer
 * Confirmed requires ≥2 sources from ≥2 independence classes. document_proof = artifact (download).
 * If only ui_state → auto-schedule time_delayed_recheck as second class.
 */

import { createVerificationReport, isOutcomeConfirmed, getFallbackSecondClass } from './verification-engine'
import { createClient } from '@/lib/supabase/server'
import {
  getOrCreatePersistentCase,
  recordCaseAttempt,
  markCaseMaintained,
  getCasesDueForRetry,
} from './recovery-engine'
import { scheduleReVerification } from './re-verification-monitor'
import type { VerificationSourceType } from './types'
import type { IndependenceClass } from './verification-independence'

export interface VerificationSourceInputWithClass {
  sourceType: VerificationSourceType
  value: Record<string, unknown>
  agrees: boolean
  independenceClass?: IndependenceClass
}

export interface OnRunCompletionInput {
  runId: string
  goalId: string
  goalType?: string
  responsibilityId?: string
  targetState: Record<string, unknown>
  verificationSources: VerificationSourceInputWithClass[]
}

/**
 * Call when pipeline would mark run complete. Uses goal-aware verification profiles.
 * Confirmed only if ≥2 sources from ≥2 independence classes. document_proof = artifact.
 */
export async function onRunCompletion(input: OnRunCompletionInput): Promise<{
  outcome: 'confirmed' | 'uncertain' | 'disputed'
  caseMaintained: boolean
  persistentCaseId?: string
}> {
  const caseRecord = await getOrCreatePersistentCase({
    responsibilityId: input.responsibilityId,
    goalId: input.goalId,
    runId: input.runId,
    targetState: input.targetState,
    currentState: input.targetState,
  })

  const sources = input.verificationSources.map((s) => ({
    ...s,
    independenceClass: s.independenceClass ?? (s.sourceType === 'document_proof' ? 'artifact' as IndependenceClass : undefined),
  }))

  const passingSourceTypes = sources.filter((s) => s.agrees).map((s) => ({ sourceType: s.sourceType }))
  const fallbackClass = getFallbackSecondClass(passingSourceTypes)

  const { outcome, sourcesAgreed, distinctClasses } = await createVerificationReport({
    runId: input.runId,
    responsibilityId: input.responsibilityId,
    persistentCaseId: caseRecord.id,
    sources,
  })

  const confirmed = isOutcomeConfirmed(outcome, sourcesAgreed, distinctClasses)
  if (!confirmed && distinctClasses < 2 && input.responsibilityId) {
    const fallbackClass = getFallbackSecondClass(passingSourceTypes)
    if (fallbackClass === 'time_delayed_recheck') {
      await scheduleReVerification({
        persistentCaseId: caseRecord.id,
        responsibilityId: input.responsibilityId,
        nextCheckAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        checkReason: 'auto_schedule_second_class_verification',
      })
    }
    return {
      outcome: 'uncertain',
      caseMaintained: false,
      persistentCaseId: caseRecord.id,
    }
  }
  if (confirmed) {
    await markCaseMaintained(caseRecord.id)
    try {
      const { onCaseMaintained } = await import('./case-skill-feedback')
      await onCaseMaintained(input.runId, caseRecord.id)
    } catch (e) {
      console.warn('Case->skill feedback failed:', e)
    }
    const supabaseClient = await createClient()
    const { data: runRow } = await supabaseClient.from('execution_runs').select('metadata').eq('id', input.runId).single()
    const skillId = (runRow as any)?.metadata?.skillId
    const blueprintId = (runRow as any)?.metadata?.blueprintId
    const goalType = (runRow as any)?.metadata?.goalType ?? 'custom'

    if (skillId) {
      try {
        const { recordSkillRun } = await import('./skill-scoring')
        await recordSkillRun({
          skillId,
          runId: input.runId,
          result: 'success',
          usedFallback: false,
          verifyClassCount: distinctClasses ?? 2,
        })
      } catch (e) {
        console.warn('recordSkillRun failed:', e)
      }
    }

    if (blueprintId) {
      try {
        const { recordBlueprintRun } = await import('./portal-validation')
        await recordBlueprintRun(blueprintId, true, goalType)
        const { updateCoverageStats } = await import('./coverage-metrics')
        await updateCoverageStats(false, true, undefined, true)
      } catch (e) {
        console.warn('Blueprint validation failed:', e)
      }
    }
    try {
      const subjectType = input.targetState?.subjectType as string | undefined
      const subjectFingerprint = input.targetState?.subjectFingerprint as string | undefined
      if (subjectType && subjectFingerprint && ['invoice', 'subscription', 'refund', 'contract', 'account_status', 'service_access'].includes(subjectType)) {
        const supabaseAuth = await createClient()
        let organizationId: string | null = null
        if (input.responsibilityId) {
          const { data: r } = await supabaseAuth.from('responsibilities').select('organization_id').eq('id', input.responsibilityId).single()
          organizationId = (r as any)?.organization_id ?? null
        }
        if (!organizationId && input.goalId) {
          const { data: g } = await supabaseAuth.from('goals').select('user_id').eq('id', input.goalId).single()
          const uid = (g as any)?.user_id
          if (uid) {
            const { data: rr } = await supabaseAuth.from('responsibilities').select('organization_id').eq('user_id', uid).not('organization_id', 'is', null).limit(1).single()
            organizationId = (rr as any)?.organization_id ?? null
          }
        }
        if (organizationId) {
          const { upsertAuthoritativeState } = await import('@/lib/authority/authority-service')
          await upsertAuthoritativeState(
            organizationId,
            subjectType as 'invoice' | 'subscription' | 'refund' | 'contract' | 'account_status' | 'service_access',
            subjectFingerprint,
            'valid',
            {
              independenceClasses: sources.filter((s) => s.agrees && s.independenceClass).map((s) => s.independenceClass!),
              classCount: distinctClasses ?? 0,
              verificationStrength: (distinctClasses ?? 0) >= 2 ? 0.9 : 0.5,
            }
          )
        }
      }
    } catch (e) {
      console.warn('Authoritative state upsert failed:', e)
    }
    if (input.responsibilityId) {
      await scheduleReVerification({
        persistentCaseId: caseRecord.id,
        responsibilityId: input.responsibilityId,
        nextCheckAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        checkReason: 'periodic_recheck_after_maintained',
      })
    }
    return { outcome, caseMaintained: true, persistentCaseId: caseRecord.id }
  }

  if (fallbackClass === 'time_delayed_recheck' && input.responsibilityId) {
    await scheduleReVerification({
      persistentCaseId: caseRecord.id,
      responsibilityId: input.responsibilityId,
      nextCheckAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      checkReason: 'time_delayed_recheck_second_class',
    })
  }

  return {
    outcome,
    caseMaintained: false,
    persistentCaseId: caseRecord.id,
  }
}

/**
 * Call when run fails or blocks. Creates/updates persistent case and records attempt for retry ladder.
 * If persistentCaseId is provided (e.g. from case_retry run), use that case and optionally update existing attempt.
 */
export async function onRunFailure(input: {
  runId: string
  goalId?: string
  responsibilityId?: string
  persistentCaseId?: string
  targetState: Record<string, unknown>
  strategyUsed: string
  outcome: 'no_progress' | 'blocked' | 'error'
  details: Record<string, unknown>
}): Promise<{ persistentCaseId: string; nextRetryAt?: Date }> {
  const supabase = await createClient()
  let caseRecord: Awaited<ReturnType<typeof getOrCreatePersistentCase>>

  if (input.persistentCaseId) {
    const { data } = await supabase
      .from('persistent_cases')
      .select('*')
      .eq('id', input.persistentCaseId)
      .single()
    if (data) {
      caseRecord = mapCaseFromRow(data)
      const { updateCaseAttemptOutcomeForRun } = await import('./recovery-engine')
      const result = await updateCaseAttemptOutcomeForRun(input.runId, input.outcome, input.details)
      const { data: runRow } = await supabase.from('execution_runs').select('metadata').eq('id', input.runId).single()
      const skillId = (runRow as any)?.metadata?.skillId
      const blueprintId = (runRow as any)?.metadata?.blueprintId
      const goalType = (runRow as any)?.metadata?.goalType ?? 'custom'

      if (skillId) {
        try {
          const { recordSkillRun } = await import('./skill-scoring')
          await recordSkillRun({
            skillId,
            runId: input.runId,
            result: input.outcome === 'blocked' ? 'blocked' : 'failed',
            usedFallback: true,
            verifyClassCount: 0,
            errorCode: (input.details as any)?.error ? 'error' : undefined,
          })
        } catch (e) {
          console.warn('recordSkillRun (failure) failed:', e)
        }
      }

      if (blueprintId) {
        try {
          const { recordBlueprintRun } = await import('./portal-validation')
          await recordBlueprintRun(blueprintId, false, goalType)
        } catch (e) {
          console.warn('Blueprint validation (failure) failed:', e)
        }
      }
      return {
        persistentCaseId: caseRecord.id,
        nextRetryAt: result?.nextRetryAt,
      }
    }
  }

  caseRecord = await getOrCreatePersistentCase({
    responsibilityId: input.responsibilityId,
    goalId: input.goalId,
    runId: input.runId,
    targetState: input.targetState,
  })

  const { nextRetryAt } = await recordCaseAttempt(
    caseRecord.id,
    input.runId,
    input.strategyUsed,
    input.outcome,
    input.details
  )

  return { persistentCaseId: caseRecord.id, nextRetryAt }
}

function mapCaseFromRow(row: any): import('./types').PersistentCase {
  return {
    id: row.id,
    responsibilityId: row.responsibility_id,
    goalId: row.goal_id,
    runId: row.run_id,
    targetState: row.target_state ?? {},
    currentState: row.current_state ?? {},
    status: row.status,
    nextRetryAt: row.next_retry_at ? new Date(row.next_retry_at) : undefined,
    confidence: parseFloat(row.confidence),
    lastAttemptId: row.last_attempt_id,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  }
}

/**
 * Get open cases due for retry (for CRON or scheduler)
 */
export { getCasesDueForRetry } from './recovery-engine'
