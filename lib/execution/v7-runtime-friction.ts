/**
 * V7 — Runtime Friction Reduction
 * In solo mode: do NOT suggest runtime node unless dev_workspace subject detected
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { DEV_WORKSPACE_SUBJECT_TYPE } from '@/lib/operator/dev-workspace-profile'

/**
 * Check if runtime node should be suggested
 */
export async function shouldSuggestRuntimeNode(
  supabase: SupabaseClient,
  organizationId: string,
  subjectType?: string
): Promise<boolean> {
  // V7: In solo mode, only suggest if dev_workspace subject detected
  const { data: org } = await supabase
    .from('organizations')
    .select('profile_type')
    .eq('id', organizationId)
    .maybeSingle()
  
  const isSolo = (org?.profile_type || 'solo') === 'solo'
  
  if (isSolo) {
    // Only suggest runtime if dev_workspace subject detected
    return subjectType === DEV_WORKSPACE_SUBJECT_TYPE
  }
  
  // Business/enterprise: suggest runtime normally
  return true
}
