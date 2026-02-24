/**
 * V11 — Monetization Integrity Lock
 * Ensures free tier never blocks verification/clearing, only gates activation
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { createApprovalRequest } from '@/lib/operator/approvals'
import { computeSubjectHash } from '@/lib/coordination/subject-hash'

export interface MonetizationCheckResult {
  allowed: boolean
  requiresUpgrade: boolean
  approvalId?: string
  redirectUrl?: string
  reason?: string
}

export interface FreeTierLimitCheckInput {
  requiresBrowser?: boolean
  requiresRuntime?: boolean
  actionFamily?: string
}

/**
 * Check if action is blocked by free tier limits
 */
export async function checkFreeTierLimits(
  supabase: SupabaseClient,
  organizationId: string,
  profileType: 'free' | 'pro' | 'enterprise',
  input?: FreeTierLimitCheckInput
): Promise<{ allowed: boolean; approvalId?: string; message?: string; redirectUrl?: string }> {
  const service = createServiceClient()

  // Pro/Enterprise: always allowed
  if (profileType !== 'free') {
    return { allowed: true }
  }

  // Free tier limits
  if (!input) {
    return { allowed: true }
  }

  // Check browser limit
  if (input.requiresBrowser) {
    const today = new Date().toISOString().split('T')[0]
    const { count: browserToday } = await service
      .from('execution_jobs_v6')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('plane', 'sidecar')
      .gte('created_at', `${today}T00:00:00Z`)

    if ((browserToday ?? 0) >= 5) {
      const approvalId = await createUpgradeApproval(service, organizationId, 'browser_limit')
      return {
        allowed: false,
        approvalId,
        message: 'Free tier limit: 5 browser tasks/day',
        redirectUrl: '/app/settings/billing',
      }
    }
  }

  // Check runtime limit (free tier: no runtime)
  if (input.requiresRuntime) {
    const approvalId = await createUpgradeApproval(service, organizationId, 'runtime_limit')
    return {
      allowed: false,
      approvalId,
      message: 'Runtime support requires Pro',
      redirectUrl: '/app/settings/billing',
    }
  }

  return { allowed: true }
}

/**
 * Create upgrade_required approval
 */
export async function createUpgradeApproval(
  service: SupabaseClient,
  organizationId: string,
  reasonCode: string,
  details?: { summary?: string; why?: string; next?: string }
): Promise<string> {
  const commandId = `upgrade-${Date.now()}`
  const { id: approvalId } = await createApprovalRequest(service, {
    organization_id: organizationId,
    subject_type: 'billing',
    subject_fingerprint: commandId,
    subject_hash: computeSubjectHash('billing', commandId),
    approval_type: 'upgrade_required',
    requested_action_family: 'upgrade',
    reason_code: reasonCode,
    reason_statement: details?.summary || 'Upgrade to continue.',
    explanation: {
      what: (details?.summary || 'Upgrade to continue.').slice(0, 80),
      why: (details?.why || 'Free tier limit reached.').slice(0, 120),
      next: (details?.next || 'Upgrade in billing.').slice(0, 120),
      responsibility: 'User',
    },
  })

  return approvalId
}

/**
 * Never block verification or clearing (always allowed)
 */
export function isVerificationOrClearing(endpoint: string): boolean {
  return endpoint.includes('/verify/') || endpoint.includes('/clearing/') || endpoint.includes('/public/v/')
}
