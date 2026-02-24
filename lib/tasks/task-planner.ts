/**
 * ExecutionOS v3.2 — Task planner. Deterministic. Creates approvals; no LLM.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import type { CompiledIntent } from '@/lib/intents/compiler'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'
import { assignIntentToLifeArea } from '@/lib/operator/life-areas'

export interface TaskRow {
  id: string
  organization_id: string
  status: string
  extracted_subject_type?: string | null
  extracted_subject_fingerprint?: string | null
  plan_summary?: string | null
  explanation?: Record<string, unknown> | null
}

export interface OrgState {
  activeIntentCount: number
  hasConnectors: boolean
}

export interface TaskPlanResult {
  plan_summary: string
  status: string
  approval_id?: string
  intent_id?: string
}

/**
 * Plan task execution. Deterministic. Creates approvals when user action needed; updates task status.
 */
export async function planTaskExecution(
  supabase: SupabaseClient,
  payload: {
    task: TaskRow
    compiledIntent: CompiledIntent
    orgState: OrgState
  }
): Promise<TaskPlanResult> {
  const { task, compiledIntent, orgState } = payload
  const orgId = task.organization_id

  if (compiledIntent.requires_input) {
    const { id: approvalId } = await createApprovalRequest(supabase, {
      organization_id: orgId,
      subject_type: 'task',
      subject_fingerprint: task.id,
      subject_hash: computeSubjectHash('task', task.id),
      approval_type: 'connect_provider',
      requested_action_family: 'missing_input',
      reason_code: 'requires_input',
      reason_statement: 'Connect one system or specify reference to continue.',
      explanation: {
        what: 'Task needs a system or reference.',
        why: 'Input was not specific enough.',
        next: 'Connect a provider or add a reference in settings.',
        responsibility: 'User',
      },
    })
    await supabase
      .from('task_requests')
      .update({
        status: 'needs_user_action',
        plan_summary: 'Waiting for system or reference.',
        explanation: { reason: 'requires_input', approval_id: approvalId },
        updated_at: new Date().toISOString(),
      })
      .eq('id', task.id)
      .eq('organization_id', orgId)
    return { plan_summary: 'Waiting for system or reference.', status: 'needs_user_action', approval_id: approvalId }
  }

  if (
    compiledIntent.subject_candidates.length > 0 &&
    compiledIntent.confidence_score >= 0.5
  ) {
    const candidate = compiledIntent.subject_candidates[0]!
    const approval_mode =
      compiledIntent.risk_category === 'low' ? 'confirm_once' : 'always_confirm'

    const { data: existingIntent } = await supabase
      .from('intents')
      .select('id')
      .eq('organization_id', orgId)
      .eq('subject_hash', candidate.subject_hash)
      .maybeSingle()

    let intent_id: string | null = (existingIntent as { id: string } | null)?.id ?? null
    if (!intent_id) {
      const { data: inserted } = await supabase
        .from('intents')
        .insert({
          organization_id: orgId,
          subject_type: candidate.subject_type,
          subject_fingerprint: candidate.subject_fingerprint,
          subject_hash: candidate.subject_hash,
          intent_type: compiledIntent.inferred_intent_type,
          desired_state_json: compiledIntent.desired_state_object,
          allowed_planes: ['connectors', 'sidecar', 'runtime_node'],
          risk_threshold: compiledIntent.risk_category === 'high' ? 0.2 : compiledIntent.risk_category === 'medium' ? 0.5 : 0.8,
          approval_mode,
          escalation_mode: 'notify',
          active: false,
        })
        .select('id')
        .single()
      intent_id = (inserted as { id: string } | null)?.id ?? null
      if (intent_id) {
        await assignIntentToLifeArea(supabase, intent_id, orgId, candidate.subject_type)
      }
    } else {
      await supabase
        .from('intents')
        .update({ approval_mode, updated_at: new Date().toISOString() })
        .eq('id', intent_id)
      await assignIntentToLifeArea(supabase, intent_id, orgId, candidate.subject_type)
    }

    if (intent_id) {
      const { id: approvalId } = await createApprovalRequest(supabase, {
        organization_id: orgId,
        intent_id,
        subject_type: candidate.subject_type,
        subject_fingerprint: candidate.subject_fingerprint,
        subject_hash: candidate.subject_hash,
        approval_type: 'confirm_once',
        requested_action_family: 'allow_operator',
        reason_code: 'allow_operator',
        reason_statement: 'Allow Operator to maintain this.',
        explanation: {
          what: 'Operator can act once you approve.',
          why: 'Authority grant required.',
          next: 'Approve in Action required.',
          responsibility: 'User',
        },
      })
      await supabase
        .from('task_requests')
        .update({
          status: 'planned',
          plan_summary: `Planned. Approve in Action required to allow operator.`,
          explanation: { intent_id, approval_id: approvalId },
          updated_at: new Date().toISOString(),
        })
        .eq('id', task.id)
        .eq('organization_id', orgId)
      return {
        plan_summary: 'Planned. Approve in Action required to allow operator.',
        status: 'planned',
        approval_id: approvalId,
        intent_id,
      }
    }
  }

  await supabase
    .from('task_requests')
    .update({
      status: task.status,
      plan_summary: 'Queued.',
      updated_at: new Date().toISOString(),
    })
    .eq('id', task.id)
    .eq('organization_id', orgId)
  return { plan_summary: 'Queued.', status: task.status }
}
