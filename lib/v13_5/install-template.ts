/**
 * V13.5 — Install template for an org. Shared by install-template route and connect_completed auto-resume.
 * No plan.steps, no payload, no PII in returned shape.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { getTemplateByCode, recordTemplateEvent, incrementTemplateCount } from '@/lib/v13_5/routine-template-engine'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash, computeOrgIdHash } from '@/lib/coordination/subject-hash'
import { computeNextRunAt } from '@/lib/v13_4/routine-compiler'

const CATEGORY_TO_SYSTEM_NAMES: Record<string, string[]> = {
  email: ['google', 'microsoft'],
  billing: ['stripe'],
  support: ['zendesk'],
  dev: ['custom', 'jira'],
  deploy: ['custom'],
  general: ['google', 'microsoft', 'stripe', 'zendesk', 'slack', 'jira', 'custom'],
}

/** Subject type from template type (existing routine mapping). */
function subjectTypeForTemplateType(templateType: string): string {
  switch (templateType) {
    case 'inbox_clean':
      return 'email_account'
    case 'billing_alignment':
      return 'billing_profile'
    case 'ticket_closure':
      return 'support_queue'
    case 'dev_check':
      return 'deployment'
    default:
      return 'custom'
  }
}

/** subject_fingerprint MUST be derived only from the connection's stable identifier (e.g. connection id). */
function subjectFingerprintFromConnection(templateType: string, connectionId: string): string {
  return `routine|${templateType}|${connectionId}`
}

export type InstallTemplateResult =
  | { status: 'connect_required'; approval_id: string; cta_url: string }
  | { status: 'awaiting_approval'; routine_id: string; approval_id: string }
  | { status: 'needs_choice'; approval_id: string }
  | { status: 'not_found' }
  /** V13.7: routine created for pack install; no approval/event (pack creates one enable_pack). */
  | { status: 'routine_created'; routine_id: string }

export interface InstallTemplateOptions {
  /** V13.7: when true, only create routine; no enable_routine approval, no template event. */
  forPackInstall?: boolean
}

export async function installTemplateForOrg(
  _supabase: SupabaseClient,
  organizationId: string,
  templateCode: string,
  options?: InstallTemplateOptions
): Promise<InstallTemplateResult> {
  const forPackInstall = options?.forPackInstall === true
  const service = createServiceClient()
  const template = await getTemplateByCode(service, templateCode)
  if (!template) return { status: 'not_found' }

  const systemNames = CATEGORY_TO_SYSTEM_NAMES[template.required_system_category] ?? CATEGORY_TO_SYSTEM_NAMES.general
  const { data: connections } = await service
    .from('org_connections')
    .select('id, system_name')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
    .in('system_name', systemNames)

  const list = (connections ?? []) as Array<{ id: string; system_name: string }>

  if (list.length === 0) {
    const provider = systemNames[0] ?? 'stripe'
    const { createImmediateConnectApproval } = await import('@/lib/v11/first-impression-lock')
    const action = await createImmediateConnectApproval(service, organizationId, provider)
    return {
      status: 'connect_required',
      approval_id: action.approvalId,
      cta_url: action.ctaUrl,
    }
  }

  const subject_type = subjectTypeForTemplateType(template.template_type)
  const now = new Date().toISOString()
  const nextRun = computeNextRunAt(template.schedule as Parameters<typeof computeNextRunAt>[0], new Date())

  if (list.length > 1) {
    const subject_fingerprint = `routine|${template.template_type}|${organizationId}`
    const subjectHash = computeSubjectHash(subject_type, subject_fingerprint)
    const { id: approvalId } = await createApprovalRequest(service, {
      organization_id: organizationId,
      subject_type: 'routine_clarify',
      subject_fingerprint,
      subject_hash: subjectHash,
      approval_type: 'clarify_routine',
      requested_action_family: 'routine',
      reason_code: 'template_install_needs_choice',
      reason_statement: 'Choose which account to use for this routine.',
      explanation: {
        what: 'Choose which account',
        why: 'This setup needs a target account.',
        next: 'Pick one to continue.',
        responsibility: 'User',
        template_code: templateCode,
      },
    })
    return { status: 'needs_choice', approval_id: approvalId }
  }

  const connectionId = list[0].id
  const subject_fingerprint = subjectFingerprintFromConnection(template.template_type, connectionId)
  const subjectHash = computeSubjectHash(subject_type, subject_fingerprint)

  const { data: routineRow, error: insertErr } = await service
    .from('operator_routines')
    .insert({
      organization_id: organizationId,
      routine_type: template.template_type,
      subject_type,
      subject_fingerprint,
      subject_hash: subjectHash,
      schedule: template.schedule,
      timezone: template.timezone,
      approval_mode: template.approval_mode,
      active: false,
      next_run_at: nextRun.toISOString(),
      updated_at: now,
    })
    .select('id')
    .single()

  if (insertErr || !routineRow) {
    await recordTemplateEvent(service, templateCode, 'install_failed')
    return { status: 'not_found' }
  }

  const routineId = (routineRow as { id: string }).id
  if (forPackInstall) {
    return { status: 'routine_created', routine_id: routineId }
  }

  const { id: approvalId } = await createApprovalRequest(service, {
    organization_id: organizationId,
    subject_type: 'routine',
    subject_fingerprint,
    subject_hash: subjectHash,
    approval_type: 'enable_routine',
    requested_action_family: 'routine',
    reason_code: 'enable_routine',
    reason_statement: "I'll check and handle this on schedule.",
    explanation: {
      what: 'Turn on routine',
      why: "I'll check and handle this on schedule.",
      next: 'Tap to activate.',
      responsibility: 'User',
      routine_id: routineId,
    },
  })

  const orgHash = computeOrgIdHash(organizationId)
  await recordTemplateEvent(service, templateCode, 'installed', orgHash)
  await incrementTemplateCount(service, templateCode, 'install_count')

  return { status: 'awaiting_approval', routine_id: routineId, approval_id: approvalId }
}
