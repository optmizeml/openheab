/**
 * EXECUTION KILL SWITCHES — Global and per-org incident controls
 * Blocks execution safely when incidents occur
 */

import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * Check if execution is disabled globally
 */
export function isExecutionDisabledGlobally(): boolean {
  return process.env.EXECUTION_DISABLE_ALL === '1'
}

/**
 * Check if execution is disabled for an organization
 */
export async function isExecutionDisabledForOrg(
  supabase: ReturnType<typeof createServiceClient>,
  organizationId: string
): Promise<{ disabled: boolean; reasonCode?: string }> {
  const { data: override } = await supabase
    .from('org_execution_overrides')
    .select('execution_disabled, reason_code')
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (override?.execution_disabled) {
    return { disabled: true, reasonCode: override.reason_code || 'ORG_DISABLED' }
  }

  return { disabled: false }
}

/**
 * Check execution status (global + org)
 */
export async function checkExecutionStatus(
  supabase: ReturnType<typeof createServiceClient>,
  organizationId: string
): Promise<{ allowed: boolean; reasonCode?: string }> {
  // Global kill switch
  if (isExecutionDisabledGlobally()) {
    return { allowed: false, reasonCode: 'GLOBAL_DISABLED' }
  }

  // Per-org kill switch
  const orgStatus = await isExecutionDisabledForOrg(supabase, organizationId)
  if (orgStatus.disabled) {
    return { allowed: false, reasonCode: orgStatus.reasonCode }
  }

  return { allowed: true }
}
