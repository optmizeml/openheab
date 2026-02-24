/**
 * ZERO-TOUCH HARDENING — C1: Access timeline events
 * Every access-related action is recorded for debugging and metrics.
 */

import { createClient } from '@/lib/supabase/server'

export type AccessEventType =
  | 'renewal_scheduled'
  | 'renewal_started'
  | 'renewal_succeeded'
  | 'renewal_failed'
  | 'captcha_seen'
  | 'mfa_requested'
  | 'login_wall_detected'
  | 'device_trusted'
  | 'device_trust_degraded'
  | 'recovery_step_started'
  | 'recovery_step_succeeded'
  | 'recovery_step_failed'
  | 'ask_user_triggered'

export interface RecordAccessEventInput {
  presenceId: string
  runId?: string
  domain: string
  eventType: AccessEventType
  detail?: Record<string, unknown>
}

export async function recordAccessEvent(input: RecordAccessEventInput): Promise<void> {
  const supabase = await createClient()
  await supabase.from('access_events').insert({
    presence_id: input.presenceId,
    run_id: input.runId ?? null,
    domain: input.domain,
    event_type: input.eventType,
    detail_json: input.detail ?? {},
  })
}

/**
 * C2: Write access summary to run metadata (on finalizeRun).
 */
export interface AccessSummary {
  accessPathUsed: 'trusted_device' | 'cookies' | 'explore'
  challenges: ('captcha' | 'mfa' | 'login_wall')[]
  presenceRiskStateBefore: string
  presenceRiskStateAfter: string
  strictVerificationEnabled: boolean
}

export async function writeAccessSummaryToRun(runId: string, summary: AccessSummary): Promise<void> {
  const supabase = await createClient()
  const { data: run } = await supabase.from('execution_runs').select('metadata').eq('id', runId).single()
  const metadata = (run as any)?.metadata ?? {}
  await supabase
    .from('execution_runs')
    .update({ metadata: { ...metadata, accessSummary: summary } })
    .eq('id', runId)
}
