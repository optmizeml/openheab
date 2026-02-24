/**
 * ExecutionOS v3.3 — Authority grants. Check before creating repeat approvals; store on approve.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * True if org has a grant for this action_family (for subject_hash or org-wide).
 */
export async function hasAuthorityGrant(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string | null,
  actionFamily: string
): Promise<boolean> {
  const { data: rows } = await supabase
    .from('operator_authority_grants')
    .select('id, subject_hash')
    .eq('organization_id', organizationId)
    .eq('action_family', actionFamily)
    .limit(10)
  const list = (rows ?? []) as { id: string; subject_hash: string | null }[]
  return list.some((r) => r.subject_hash === null || r.subject_hash === subjectHash)
}

/**
 * Store grant after user approves action_family scope.
 */
export async function storeAuthorityGrant(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string | null,
  actionFamily: string,
  scopeLevel: 'intent' | 'life_area'
): Promise<void> {
  await supabase.from('operator_authority_grants').insert({
    organization_id: organizationId,
    subject_hash: subjectHash,
    action_family: actionFamily,
    scope_level: scopeLevel,
  })
}
