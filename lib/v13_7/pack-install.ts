/**
 * V13.7 — Pack install flow. Fail closed. No execution. Creates routines + approvals only.
 * Shared by POST /api/org/[id]/packs/install and connect_completed auto-resume.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash, computeOrgIdHash } from '@/lib/coordination/subject-hash'
import {
  getPackByCode,
  validatePackCode,
  recordPackEvent,
  incrementPackCount,
} from '@/lib/v13_7/pack-engine'
import { installTemplateForOrg } from '@/lib/v13_5/install-template'
import { isStrictModeEnabled } from '@/lib/v11/health-guard'
import { isPackEligibleForTrending } from '@/lib/v13_8/pack-quality-gates'

const CATEGORY_TO_SYSTEM_NAMES: Record<string, string[]> = {
  email: ['google', 'microsoft'],
  billing: ['stripe'],
  support: ['zendesk'],
  dev: ['custom', 'jira'],
  deploy: ['custom'],
  general: ['google', 'microsoft', 'stripe', 'zendesk', 'slack', 'jira', 'custom'],
}

export type PackInstallResult =
  | { status: 'connect_required'; approval_id: string; cta_url: string }
  | { status: 'needs_choice'; approval_id: string }
  | { status: 'awaiting_approval'; approval_id: string; routine_ids_count: number }
  | { status: 'not_found' }
  | { status: 'invalid_code' }

/**
 * Run pack install for an org. Does not execute anything. Creates routines + approvals only.
 */
export async function installPackForOrg(
  supabase: SupabaseClient,
  organizationId: string,
  packCode: string,
  options: { ref_code?: string | null; by?: string | null } = {}
): Promise<PackInstallResult> {
  if (!validatePackCode(packCode)) return { status: 'invalid_code' }
  const service = createServiceClient()
  const pack = await getPackByCode(service, packCode)
  if (!pack) return { status: 'not_found' }

  const required = pack.required_system_categories ?? []
  const systemNamesByCategory: Record<string, string[]> = {}
  for (const cat of required) {
    systemNamesByCategory[cat] = CATEGORY_TO_SYSTEM_NAMES[cat] ?? CATEGORY_TO_SYSTEM_NAMES.general
  }

  // Any required category with zero connections -> connect_required
  for (const cat of required) {
    const names = systemNamesByCategory[cat] ?? []
    const { count } = await service
      .from('org_connections')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('status', 'active')
      .in('system_name', names.length ? names : ['stripe'])
    if ((count ?? 0) === 0) {
      const provider = names[0] ?? 'stripe'
      const ctaUrl = `/org/${organizationId}/integrations?provider=${provider}`
      const subjectId = `pack-install|${packCode}|${organizationId}`
      const subjectHash = computeSubjectHash('pack_install', subjectId)
      const { id: approvalId } = await createApprovalRequest(service, {
        organization_id: organizationId,
        subject_type: 'pack_install',
        subject_fingerprint: subjectId,
        subject_hash: subjectHash,
        approval_type: 'pack_install_connect_required',
        requested_action_family: 'connect',
        reason_code: 'pack_install_connect_required',
        reason_statement: 'Connect one system to install this pack.',
        explanation: {
          what: 'Connect one system to install',
          why: 'This pack needs access to run.',
          next: 'Connect in settings, then return here.',
          responsibility: 'User',
          pack_code: packCode,
          cta_url: ctaUrl,
        },
      })
      await service.from('pending_pack_installs').insert({
        organization_id: organizationId,
        pack_code: packCode,
        expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      })
      return {
        status: 'connect_required',
        approval_id: approvalId,
        cta_url: ctaUrl,
      }
    }
  }

  // Any required category with multiple connections -> needs_choice (one approval)
  for (const cat of required) {
    const names = systemNamesByCategory[cat] ?? []
    const { data: conns } = await service
      .from('org_connections')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('status', 'active')
      .in('system_name', names.length ? names : ['stripe'])
    const list = (conns ?? []) as { id: string }[]
    if (list.length > 1) {
      const subjectId = `pack-install|${packCode}|${organizationId}`
      const subjectHash = computeSubjectHash('pack_install', subjectId)
      const { id: approvalId } = await createApprovalRequest(service, {
        organization_id: organizationId,
        subject_type: 'pack_install',
        subject_fingerprint: subjectId,
        subject_hash: subjectHash,
        approval_type: 'pack_install_needs_choice',
        requested_action_family: 'routine',
        reason_code: 'pack_install_needs_choice',
        reason_statement: 'Choose which account to use for this pack.',
        explanation: {
          what: 'Choose which account',
          why: 'This pack needs a target account.',
          next: 'Pick one to continue.',
          responsibility: 'User',
          pack_code: packCode,
          category: cat,
        },
      })
      return { status: 'needs_choice', approval_id: approvalId }
    }
  }

  const strictMode = await isStrictModeEnabled(service, organizationId)
  const eligible = await isPackEligibleForTrending(supabase, packCode)
  const approvalMode = (pack as { approval_mode?: string }).approval_mode ?? 'confirm_once'
  const useOneApproval =
    approvalMode === 'confirm_once' && !strictMode && eligible

  if (!useOneApproval) {
    let firstApprovalId: string | null = null
    let count = 0
    for (const templateCode of pack.template_codes) {
      const result = await installTemplateForOrg(supabase, organizationId, templateCode)
      if (result.status === 'connect_required' || result.status === 'needs_choice') {
        await recordPackEvent(service, { pack_code: packCode, event_type: 'install_failed', org_id_hash: computeOrgIdHash(organizationId), ref_code: options.ref_code ?? options.by ?? null })
        return result.status === 'connect_required'
          ? { status: 'connect_required', approval_id: result.approval_id, cta_url: result.cta_url }
          : { status: 'needs_choice', approval_id: result.approval_id }
      }
      if (result.status === 'awaiting_approval') {
        count++
        if (!firstApprovalId) firstApprovalId = result.approval_id
      }
    }
    if (count === 0) {
      await recordPackEvent(service, { pack_code: packCode, event_type: 'install_failed', org_id_hash: computeOrgIdHash(organizationId), ref_code: options.ref_code ?? options.by ?? null })
      return { status: 'not_found' }
    }
    const orgHash = computeOrgIdHash(organizationId)
    const refCode = options.ref_code ?? (options.by && /^[A-Z0-9]{6,16}$/.test(options.by) ? options.by : null)
    await recordPackEvent(service, { pack_code: packCode, event_type: 'installed', org_id_hash: orgHash, ref_code: refCode })
    await incrementPackCount(service, packCode, 'install_count')
    return {
      status: 'awaiting_approval',
      approval_id: firstApprovalId ?? '',
      routine_ids_count: count,
    }
  }

  const routineIds: string[] = []
  for (const templateCode of pack.template_codes) {
    const result = await installTemplateForOrg(supabase, organizationId, templateCode, { forPackInstall: true })
    if (result.status === 'routine_created') {
      routineIds.push(result.routine_id)
      continue
    }
    if (result.status === 'connect_required' || result.status === 'needs_choice') {
      await recordPackEvent(service, { pack_code: packCode, event_type: 'install_failed', org_id_hash: computeOrgIdHash(organizationId), ref_code: options.ref_code ?? options.by ?? null })
      return result.status === 'connect_required'
        ? { status: 'connect_required', approval_id: result.approval_id, cta_url: result.cta_url }
        : { status: 'needs_choice', approval_id: result.approval_id }
    }
  }

  if (routineIds.length === 0) {
    await recordPackEvent(service, { pack_code: packCode, event_type: 'install_failed', org_id_hash: computeOrgIdHash(organizationId), ref_code: options.ref_code ?? options.by ?? null })
    return { status: 'not_found' }
  }

  const subjectId = `pack-enable|${packCode}|${organizationId}`
  const subjectHash = computeSubjectHash('pack_enable', subjectId)
  const { id: approvalId } = await createApprovalRequest(service, {
    organization_id: organizationId,
    subject_type: 'pack_enable',
    subject_fingerprint: subjectId,
    subject_hash: subjectHash,
    approval_type: 'enable_pack',
    requested_action_family: 'routine',
    reason_code: 'enable_pack',
    reason_statement: "I'll run these routines on schedule.",
    explanation: {
      what: 'Turn on this pack',
      why: "I'll run these routines on schedule.",
      next: 'Tap to activate.',
      responsibility: 'User',
      routine_ids: routineIds,
    },
  })

  const orgHash = computeOrgIdHash(organizationId)
  const refCode = options.ref_code ?? (options.by && /^[A-Z0-9]{6,16}$/.test(options.by) ? options.by : null)
  await recordPackEvent(service, { pack_code: packCode, event_type: 'installed', org_id_hash: orgHash, ref_code: refCode })
  await incrementPackCount(service, packCode, 'install_count')

  return {
    status: 'awaiting_approval',
    approval_id: approvalId,
    routine_ids_count: routineIds.length,
  }
}
