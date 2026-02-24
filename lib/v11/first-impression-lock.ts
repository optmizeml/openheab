/**
 * V11 — First Impression Guarantee
 * Ensures first click leads to action, never dead-end
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'

export interface FirstImpressionAction {
  type: 'connect_provider'
  provider: string
  approvalId: string
  ctaUrl: string
}

/**
 * Check if user is new solo with no connected systems
 */
export async function isNewSoloUser(
  supabase: SupabaseClient,
  organizationId: string
): Promise<boolean> {
  const service = createServiceClient()

  // Check if has connectors
  const { count: connectorCount } = await service
    .from('org_connections')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'active')

  // Check if has command history
  const { count: commandCount } = await service
    .from('command_requests')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)

  // Check if solo mode
  const { data: org } = await service
    .from('organizations')
    .select('profile_type')
    .eq('id', organizationId)
    .maybeSingle()

  const isSolo = org?.profile_type === 'solo' || !org?.profile_type

  return isSolo && (connectorCount ?? 0) === 0 && (commandCount ?? 0) === 0
}

/**
 * Create immediate connect_provider approval for suggestion click
 * Never asks clarification first
 */
export async function createImmediateConnectApproval(
  supabase: SupabaseClient,
  organizationId: string,
  provider: string
): Promise<FirstImpressionAction> {
  const service = createServiceClient()

  const commandId = `first-impression-${Date.now()}`
  const subjectHash = computeSubjectHash('command', commandId)

  const { id: approvalId } = await createApprovalRequest(service, {
    organization_id: organizationId,
    subject_type: 'command',
    subject_fingerprint: commandId,
    subject_hash: subjectHash,
    approval_type: 'connect_provider',
    requested_action_family: 'connect',
    reason_code: 'first_impression_connect',
    reason_statement: `Connect ${provider} to begin.`,
    explanation: {
      what: `Connect ${provider} to handle this.`,
      why: 'This task requires a connected system.',
      next: 'Connect in integrations.',
      responsibility: 'User',
    },
  })

  return {
    type: 'connect_provider',
    provider,
    approvalId,
    ctaUrl: `/org/${organizationId}/integrations?provider=${provider}`,
  }
}

/**
 * Get first impression suggestions (static list)
 */
export const FIRST_IMPRESSION_SUGGESTIONS = [
  { text: 'Fix billing alignment', provider: 'stripe' },
  { text: 'Clean inbox', provider: 'gmail' },
  { text: 'Close support tickets', provider: 'zendesk' },
  { text: 'Fix tests', provider: 'github' },
] as const
