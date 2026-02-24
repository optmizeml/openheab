/**
 * VENDOR NATIVE ENFORCEMENT LAYER — Delegation service
 * Record intent, check authority, enqueue operation. ExecutionOS becomes executor of record.
 */

import { createClient } from '@/lib/supabase/server'
import { checkAuthority } from '@/lib/authority/authority-service'
import type { SubjectType, IntendedAction } from '@/lib/authority/types'
import { randomUUID } from 'crypto'

export interface DelegateExecuteInput {
  external_system: string
  workflow_name: string
  subject_type: SubjectType
  subject_fingerprint: string
  intended_action: IntendedAction
  metadata?: Record<string, unknown>
  organization_id?: string
}

export type DelegateResult =
  | { accepted: true; tracking_id: string }
  | { pending: true }
  | { denied: true; reason_code?: string }

/**
 * Resolve organization for delegation (body or from subject/link).
 */
async function resolveOrg(
  supabase: Awaited<ReturnType<typeof createClient>>,
  bodyOrg: string | undefined,
  subjectType: string,
  subjectFingerprint: string
): Promise<string | null> {
  if (bodyOrg) return bodyOrg
  const { data: state } = await supabase
    .from('authoritative_states')
    .select('organization_id')
    .eq('subject_type', subjectType)
    .eq('subject_fingerprint', subjectFingerprint)
    .order('verified_at', { ascending: false })
    .limit(1)
    .single()
  return (state as any)?.organization_id ?? null
}

/**
 * Record delegation intent and check authority; return accepted/pending/denied.
 * When accepted, intent is stored with status=accepted and tracking_id; caller enqueues operation.
 */
export async function processDelegateExecute(input: DelegateExecuteInput): Promise<DelegateResult> {
  const supabase = await createClient()
  const organizationId = await resolveOrg(
    supabase,
    input.organization_id,
    input.subject_type,
    input.subject_fingerprint
  )

  const trackingId = `del-${randomUUID().slice(0, 12)}`
  const { data: intentRow, error: insertErr } = await supabase
    .from('delegation_intents')
    .insert({
      tracking_id: trackingId,
      organization_id: organizationId ?? null,
      external_system: input.external_system,
      workflow_name: input.workflow_name,
      subject_type: input.subject_type,
      subject_fingerprint: input.subject_fingerprint,
      intended_action: input.intended_action,
      metadata: input.metadata ?? {},
      status: 'pending',
    })
    .select('id')
    .single()

  if (insertErr || !intentRow) {
    console.error('[VNEL] delegation_intents insert failed', insertErr)
    return { denied: true, reason_code: 'RECORD_FAILED' }
  }

  const result = await checkAuthority({
    organizationId: organizationId ?? null,
    subjectType: input.subject_type,
    subjectFingerprint: input.subject_fingerprint,
    intendedAction: input.intended_action,
  })

  if (result.decision === 'deny') {
    await supabase
      .from('delegation_intents')
      .update({ status: 'denied', updated_at: new Date().toISOString() })
      .eq('id', (intentRow as any).id)
    return { denied: true, reason_code: result.reasonCode }
  }

  if (result.decision === 'review') {
    await supabase
      .from('delegation_intents')
      .update({ status: 'review', updated_at: new Date().toISOString() })
      .eq('id', (intentRow as any).id)
    return { pending: true }
  }

  // allow
  await supabase
    .from('delegation_intents')
    .update({ status: 'accepted', updated_at: new Date().toISOString() })
    .eq('id', (intentRow as any).id)

  return { accepted: true, tracking_id: trackingId }
}

/**
 * Get delegation intent by tracking_id.
 */
export async function getDelegationIntentByTrackingId(trackingId: string): Promise<{
  id: string
  status: string
  final_state?: string
  run_id?: string
  completed_at?: string
  organization_id?: string
  subject_type?: string
  subject_fingerprint?: string
  external_system?: string
  workflow_name?: string
} | null> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('delegation_intents')
    .select('id, status, final_state, run_id, completed_at, organization_id, subject_type, subject_fingerprint, external_system, workflow_name')
    .eq('tracking_id', trackingId)
    .single()
  return data as any
}
