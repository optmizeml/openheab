/**
 * EEL — Resolve organization_id for transaction intents
 * Priority: (a) explicit in body (b) user's current org from responsibilities (c) authoritative_states by subject.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

export type SubjectType =
  | 'invoice'
  | 'subscription'
  | 'refund'
  | 'contract'
  | 'account_status'
  | 'service_access'

export interface ResolveOrgResult {
  organizationId: string | null
  source: 'body' | 'user' | 'subject' | 'none'
}

/**
 * Resolve organization_id for authority pre-check/check.
 * (a) bodyOrg if present (b) from responsibilities by user_id (c) from authoritative_states by subject_type + subject_fingerprint.
 */
export async function resolveOrganizationForIntent(
  supabase: SupabaseClient,
  options: {
    bodyOrg: string | null | undefined
    userId?: string
    subjectType: SubjectType
    subjectFingerprint: string
  }
): Promise<ResolveOrgResult> {
  if (options.bodyOrg) {
    return { organizationId: options.bodyOrg, source: 'body' }
  }
  if (options.userId) {
    const { data: profile } = await supabase
      .from('responsibilities')
      .select('organization_id')
      .eq('user_id', options.userId)
      .not('organization_id', 'is', null)
      .limit(1)
      .single()
    const org = (profile as any)?.organization_id
    if (org) return { organizationId: org, source: 'user' }
  }
  const { data: state } = await supabase
    .from('authoritative_states')
    .select('organization_id')
    .eq('subject_type', options.subjectType)
    .eq('subject_fingerprint', options.subjectFingerprint)
    .order('verified_at', { ascending: false })
    .limit(1)
    .single()
  const org = (state as any)?.organization_id
  if (org) return { organizationId: org, source: 'subject' }
  return { organizationId: null, source: 'none' }
}
