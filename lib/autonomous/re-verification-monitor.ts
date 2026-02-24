/**
 * AUTONOMOUS OPERATOR CORE — MONITORING (REALITY MAINTENANCE)
 * After success: schedule periodic re-verification.
 * If state reverts → reopen case automatically.
 */

import { createClient } from '@/lib/supabase/server'
import { getCasesDueForRetry, getOrCreatePersistentCase } from './recovery-engine'

export interface ReVerificationScheduleInput {
  persistentCaseId: string
  responsibilityId: string
  nextCheckAt: Date
  checkReason: string
}

/**
 * Schedule re-verification after a case is maintained
 */
export async function scheduleReVerification(
  input: ReVerificationScheduleInput
): Promise<string> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('re_verification_schedules')
    .insert({
      persistent_case_id: input.persistentCaseId,
      responsibility_id: input.responsibilityId,
      next_check_at: input.nextCheckAt.toISOString(),
      check_reason: input.checkReason,
    })
    .select('id')
    .single()
  return data?.id ?? ''
}

/**
 * Get schedules due for check
 */
export async function getSchedulesDueForCheck(limit: number = 50): Promise<
  Array<{
    id: string
    persistentCaseId: string
    responsibilityId: string
    nextCheckAt: Date
    checkReason: string
    requiresBrowserAction: boolean
  }>
> {
  const supabase = await createClient()
  const now = new Date().toISOString()
  const { data } = await supabase
    .from('re_verification_schedules')
    .select('*')
    .eq('state_reverted', false)
    .lte('next_check_at', now)
    .order('next_check_at')
    .limit(limit)
  return (data ?? []).map((row: any) => ({
    id: row.id,
    persistentCaseId: row.persistent_case_id,
    responsibilityId: row.responsibility_id,
    nextCheckAt: new Date(row.next_check_at),
    checkReason: row.check_reason,
    requiresBrowserAction: !!row.requires_browser_action,
  }))
}

const NEXT_CHECK_AFTER_MS = 24 * 60 * 60 * 1000 // 24h when confirmed; keep schedule active

/**
 * Record re-verification check result; if state reverted, reopen case.
 * When not reverted, advance next_check_at so schedule stays active for future checks.
 */
export async function recordReVerificationCheck(
  scheduleId: string,
  stateReverted: boolean
): Promise<{ caseReopened: boolean }> {
  const supabase = await createClient()
  const now = new Date()
  const nextCheckAt = new Date(now.getTime() + NEXT_CHECK_AFTER_MS)

  const updatePayload: Record<string, string | boolean> = {
    last_checked_at: now.toISOString(),
    state_reverted: stateReverted,
    updated_at: now.toISOString(),
  }
  if (!stateReverted) updatePayload.next_check_at = nextCheckAt.toISOString()
  await supabase.from('re_verification_schedules').update(updatePayload).eq('id', scheduleId)

  if (!stateReverted) return { caseReopened: false }

  const { data: schedule } = await supabase
    .from('re_verification_schedules')
    .select('persistent_case_id')
    .eq('id', scheduleId)
    .single()
  if (!schedule) return { caseReopened: false }

  await supabase
    .from('persistent_cases')
    .update({
      status: 'open',
      next_retry_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', schedule.persistent_case_id)

  return { caseReopened: true }
}

/**
 * Run re-verification monitor (e.g. from CRON): process due schedules.
 * If requires_browser_action → reopen case and set next_retry_at so case runner runs reverify attempt.
 * If reverted → reopen case + case runner will retry. If confirmed → mark checked, keep schedule active.
 */
export async function runReVerificationMonitor(): Promise<{
  schedulesChecked: number
  casesReopened: number
  casesDueForRetry: number
}> {
  const supabase = await createClient()
  const schedules = await getSchedulesDueForCheck(50)
  let casesReopened = 0

  for (const s of schedules) {
    if (s.requiresBrowserAction) {
      await recordReVerificationCheck(s.id, false)
      const { data: caseRow } = await supabase
        .from('persistent_cases')
        .select('target_state')
        .eq('id', s.persistentCaseId)
        .single()
      const targetState = (caseRow as any)?.target_state ?? {}
      const updatedTarget = {
        ...targetState,
        goalType: 'reverify',
        source: 'reverification_revert',
        preferDocumentProof: true,
      }
      await supabase
        .from('persistent_cases')
        .update({
          status: 'open',
          target_state: updatedTarget,
          next_retry_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', s.persistentCaseId)
      casesReopened++
    } else {
      await recordReVerificationCheck(s.id, false)
    }
  }

  const cases = await getCasesDueForRetry(50)
  return {
    schedulesChecked: schedules.length,
    casesReopened,
    casesDueForRetry: cases.length,
  }
}
