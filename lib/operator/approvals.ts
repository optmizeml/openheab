/**
 * ExecutionOS v3.2 — Operator approvals. Create, list, approve, deny. De-duped. No PII.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type ApprovalType =
  | 'execute_step'
  | 'enable_scope'
  | 'confirm_once'
  | 'destructive_step'
  | 'connect_provider'
  | 'upgrade_required'
  | 'suggest_goal'
  | 'suggest_autofix' // V13.3 solo autopilot
  | 'enable_routine' // V13.4
  | 'clarify_routine' // V13.4
  | 'routine_action_required' // V13.4
  | 'allow_operator'
  | 'clarify_command'
  | 'pair_device'
  | 'install_runtime_node'
  | 'pack_install_connect_required' // V13.7
  | 'pack_install_needs_choice' // V13.7
  | 'enable_pack' // V13.7

export type ApprovalStatus = 'pending' | 'approved' | 'denied' | 'expired'

export interface ExplanationShape {
  what?: string
  why?: string
  next?: string
  responsibility?: string
  goal_id?: string
  routine_id?: string
  goal_type?: string
  template_code?: string
  pack_code?: string
  cta_url?: string
  category?: string
  routine_ids?: string[]
}

export interface CreateApprovalPayload {
  organization_id: string
  intent_id?: string | null
  subject_type: string
  subject_fingerprint: string
  subject_hash: string
  approval_type: ApprovalType
  requested_action_family: string
  requested_action_key?: string | null
  requested_plane?: string | null
  request_idempotency_key?: string | null
  reason_code: string
  reason_statement: string
  explanation?: ExplanationShape
}

function truncateReason(s: string): string {
  if (s.length <= 140) return s
  return s.slice(0, 137) + '...'
}

/**
 * Create approval request. De-dupe: if same org + subject_hash + approval_type + requested_action_family pending, return existing id.
 */
export async function createApprovalRequest(
  supabase: SupabaseClient,
  payload: CreateApprovalPayload
): Promise<{ id: string; created: boolean }> {
  const reason_statement = truncateReason(payload.reason_statement)
  const expires_at = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  const now = new Date().toISOString()

  const { data: existing } = await supabase
    .from('operator_approvals')
    .select('id')
    .eq('organization_id', payload.organization_id)
    .eq('subject_hash', payload.subject_hash)
    .eq('approval_type', payload.approval_type)
    .eq('requested_action_family', payload.requested_action_family)
    .eq('status', 'pending')
    .maybeSingle()

  if (existing) {
    return { id: (existing as { id: string }).id, created: false }
  }

  const { data: inserted, error } = await supabase
    .from('operator_approvals')
    .insert({
      organization_id: payload.organization_id,
      intent_id: payload.intent_id ?? null,
      subject_type: payload.subject_type,
      subject_fingerprint: payload.subject_fingerprint,
      subject_hash: payload.subject_hash,
      approval_type: payload.approval_type,
      requested_action_family: payload.requested_action_family,
      requested_action_key: payload.requested_action_key ?? null,
      requested_plane: payload.requested_plane ?? null,
      request_idempotency_key: payload.request_idempotency_key ?? null,
      reason_code: payload.reason_code,
      reason_statement,
      explanation: payload.explanation ?? {},
      status: 'pending',
      expires_at,
      updated_at: now,
    })
    .select('id')
    .single()

  if (error) throw error
  return { id: (inserted as { id: string }).id, created: true }
}

export interface PendingApprovalRow {
  id: string
  organization_id: string
  intent_id: string | null
  subject_type: string
  subject_fingerprint: string
  subject_hash: string
  approval_type: string
  requested_action_family: string
  requested_action_key: string | null
  requested_plane: string | null
  request_idempotency_key: string | null
  reason_code: string
  reason_statement: string
  explanation: ExplanationShape
  status: string
  expires_at: string
  created_at: string
}

export async function getApprovalById(
  supabase: SupabaseClient,
  orgId: string,
  approvalId: string
): Promise<PendingApprovalRow | null> {
  const { data } = await supabase
    .from('operator_approvals')
    .select('*')
    .eq('id', approvalId)
    .eq('organization_id', orgId)
    .maybeSingle()
  return (data ?? null) as PendingApprovalRow | null
}

export async function listPendingApprovals(
  supabase: SupabaseClient,
  orgId: string,
  limit: number = 50
): Promise<PendingApprovalRow[]> {
  const { data } = await supabase
    .from('operator_approvals')
    .select('*')
    .eq('organization_id', orgId)
    .eq('status', 'pending')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data ?? []) as PendingApprovalRow[]
}

export async function approveRequest(
  supabase: SupabaseClient,
  orgId: string,
  approvalId: string
): Promise<{
  ok: boolean
  approval_type: string
  request_idempotency_key: string | null
  intent_id: string | null
  requested_action_family: string
}> {
  const { data: row, error: fetchErr } = await supabase
    .from('operator_approvals')
    .select('id, approval_type, request_idempotency_key, intent_id, requested_action_family, status')
    .eq('id', approvalId)
    .eq('organization_id', orgId)
    .single()

  if (fetchErr || !row || (row as { status: string }).status !== 'pending') {
    return { ok: false, approval_type: '', request_idempotency_key: null, intent_id: null, requested_action_family: '' }
  }

  const r = row as {
    approval_type: string
    request_idempotency_key: string | null
    intent_id: string | null
    requested_action_family: string
  }
  const now = new Date().toISOString()
  await supabase
    .from('operator_approvals')
    .update({ status: 'approved', updated_at: now })
    .eq('id', approvalId)
    .eq('organization_id', orgId)

  return {
    ok: true,
    approval_type: r.approval_type,
    request_idempotency_key: r.request_idempotency_key,
    intent_id: r.intent_id,
    requested_action_family: r.requested_action_family ?? '',
  }
}

export async function denyRequest(
  supabase: SupabaseClient,
  orgId: string,
  approvalId: string
): Promise<boolean> {
  const now = new Date().toISOString()
  const { error } = await supabase
    .from('operator_approvals')
    .update({ status: 'denied', updated_at: now })
    .eq('id', approvalId)
    .eq('organization_id', orgId)
  return !error
}

export async function expireOldApprovals(supabase: SupabaseClient): Promise<number> {
  const now = new Date().toISOString()
  const { data } = await supabase
    .from('operator_approvals')
    .update({ status: 'expired', updated_at: now })
    .lt('expires_at', now)
    .eq('status', 'pending')
    .select('id')
  return (data ?? []).length
}
