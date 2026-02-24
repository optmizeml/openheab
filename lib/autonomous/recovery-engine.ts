/**
 * AUTONOMOUS OPERATOR CORE — LAYER 4: RECOVERY ENGINE (OUTCOME OWNERSHIP)
 * A case remains open until real-world state is confirmed true.
 * Retry ladder: retry_immediate → retry_delayed → alternate_path → support_contact → scheduled_recheck → future_event_verification
 */

import { createClient } from '@/lib/supabase/server'
import type {
  PersistentCase,
  PersistentCaseStatus,
  CaseAttemptOutcome,
  EscalationType,
} from './types'

const RETRY_LADDER: EscalationType[] = [
  'retry_immediate',
  'retry_delayed',
  'alternate_path',
  'support_contact',
  'scheduled_recheck',
  'future_event_verification',
]

export interface CreatePersistentCaseInput {
  responsibilityId?: string
  goalId?: string
  runId?: string
  targetState: Record<string, unknown>
  currentState?: Record<string, unknown>
}

/**
 * Create or get persistent case for responsibility/goal
 */
export async function getOrCreatePersistentCase(
  input: CreatePersistentCaseInput
): Promise<PersistentCase> {
  const supabase = await createClient()

  if (input.responsibilityId) {
    const { data: existing } = await supabase
      .from('persistent_cases')
      .select('*')
      .eq('responsibility_id', input.responsibilityId)
      .in('status', ['open', 'attempting', 'verifying', 'maintained'])
      .order('created_at', { ascending: false })
      .limit(1)
      .single()
    if (existing) return mapCase(existing)
  }

  if (input.goalId) {
    const { data: existing } = await supabase
      .from('persistent_cases')
      .select('*')
      .eq('goal_id', input.goalId)
      .in('status', ['open', 'attempting', 'verifying', 'maintained'])
      .order('created_at', { ascending: false })
      .limit(1)
      .single()
    if (existing) return mapCase(existing)
  }

  const { data: created } = await supabase
    .from('persistent_cases')
    .insert({
      responsibility_id: input.responsibilityId ?? null,
      goal_id: input.goalId ?? null,
      run_id: input.runId ?? null,
      target_state: input.targetState,
      current_state: input.currentState ?? {},
      status: 'open',
      confidence: 0,
    })
    .select()
    .single()
  if (!created) throw new Error('Failed to create persistent case')
  return mapCase(created)
}

/**
 * Get persistent case by id (for policy checks)
 */
export async function getPersistentCase(caseId: string): Promise<PersistentCase | null> {
  const supabase = await createClient()
  const { data } = await supabase.from('persistent_cases').select('*').eq('id', caseId).single()
  return data ? mapCase(data) : null
}

/**
 * Record attempt and schedule next retry from ladder
 */
export async function recordCaseAttempt(
  caseId: string,
  runId: string | undefined,
  strategyUsed: string,
  outcome: CaseAttemptOutcome,
  details: Record<string, unknown>
): Promise<{ attemptId: string; nextRetryAt?: Date; escalationType?: EscalationType }> {
  const supabase = await createClient()

  const { data: attempt } = await supabase
    .from('case_attempts')
    .insert({
      persistent_case_id: caseId,
      run_id: runId ?? null,
      strategy_used: strategyUsed,
      outcome,
      details,
    })
    .select('id')
    .single()
  if (!attempt) throw new Error('Failed to create case attempt')

  const status: PersistentCaseStatus = outcome === 'progress' ? 'verifying' : 'open'
  let nextRetryAt: Date | undefined
  let escalationType: EscalationType | undefined

  if (outcome !== 'progress') {
    const { data: escalations } = await supabase
      .from('case_escalations')
      .select('escalation_type')
      .eq('persistent_case_id', caseId)
    const used = new Set((escalations ?? []).map((e: any) => e.escalation_type))
    const next = RETRY_LADDER.find((e) => !used.has(e)) ?? 'future_event_verification'
    escalationType = next

    const delayMs =
      next === 'retry_immediate'
        ? 0
        : next === 'retry_delayed'
          ? 5 * 60 * 1000
          : next === 'scheduled_recheck'
            ? 24 * 60 * 60 * 1000
            : 60 * 60 * 1000
    nextRetryAt = new Date(Date.now() + delayMs)

    await supabase.from('case_escalations').insert({
      persistent_case_id: caseId,
      escalation_type: next,
      scheduled_at: nextRetryAt.toISOString(),
    })
  }

  await supabase
    .from('persistent_cases')
    .update({
      status,
      last_attempt_id: attempt.id,
      next_retry_at: nextRetryAt?.toISOString() ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', caseId)

  return { attemptId: attempt.id, nextRetryAt, escalationType }
}

/**
 * Update existing case attempt (by runId) and schedule next retry. Used when a case_retry run completes.
 */
export async function updateCaseAttemptOutcomeForRun(
  runId: string,
  outcome: CaseAttemptOutcome,
  details: Record<string, unknown>
): Promise<{ caseId: string; nextRetryAt?: Date; escalationType?: EscalationType } | null> {
  const supabase = await createClient()
  const { data: attempt } = await supabase
    .from('case_attempts')
    .select('id, persistent_case_id, strategy_used')
    .eq('run_id', runId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()
  if (!attempt) return null

  await supabase
    .from('case_attempts')
    .update({ outcome, details })
    .eq('id', attempt.id)

  const caseId = attempt.persistent_case_id
  const status: PersistentCaseStatus = outcome === 'progress' ? 'verifying' : 'open'
  let nextRetryAt: Date | undefined
  let escalationType: EscalationType | undefined

  if (outcome !== 'progress') {
    const { data: escalations } = await supabase
      .from('case_escalations')
      .select('escalation_type')
      .eq('persistent_case_id', caseId)
    const used = new Set((escalations ?? []).map((e: any) => e.escalation_type))
    const next = RETRY_LADDER.find((e) => !used.has(e)) ?? 'future_event_verification'
    escalationType = next
    const delayMs =
      next === 'retry_immediate' ? 0
      : next === 'retry_delayed' ? 5 * 60 * 1000
      : next === 'scheduled_recheck' ? 24 * 60 * 60 * 1000
      : 60 * 60 * 1000
    nextRetryAt = new Date(Date.now() + delayMs)
    await supabase.from('case_escalations').insert({
      persistent_case_id: caseId,
      escalation_type: next,
      scheduled_at: nextRetryAt.toISOString(),
    })
  }

  await supabase
    .from('persistent_cases')
    .update({
      status,
      last_attempt_id: attempt.id,
      next_retry_at: nextRetryAt?.toISOString() ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', caseId)

  return { caseId, nextRetryAt, escalationType }
}

/**
 * Mark case as maintained (real-world state confirmed)
 */
export async function markCaseMaintained(caseId: string): Promise<void> {
  const supabase = await createClient()
  await supabase
    .from('persistent_cases')
    .update({
      status: 'maintained',
      next_retry_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', caseId)
}

/**
 * Get cases due for retry
 */
export async function getCasesDueForRetry(limit: number = 50): Promise<PersistentCase[]> {
  const supabase = await createClient()
  const now = new Date().toISOString()
  const { data } = await supabase
    .from('persistent_cases')
    .select('*')
    .in('status', ['open', 'attempting'])
    .not('next_retry_at', 'is', null)
    .lte('next_retry_at', now)
    .order('next_retry_at')
    .limit(limit)
  return (data ?? []).map(mapCase)
}

function mapCase(row: any): PersistentCase {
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
