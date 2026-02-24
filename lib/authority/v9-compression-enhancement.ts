/**
 * V9 — Enhanced Authority Compression
 * Shows "Handled automatically from now on." for Free users when safe,
 * with upgrade_required when limits hit
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { shouldAutoUpgradeAuthority, hasAuthorityMagicShown } from '@/lib/authority/v8-compression-optimization'

export interface CompressionCheckResult {
  shouldShowBanner: boolean
  shouldAutoRun: boolean
  requiresUpgrade: boolean
  actionFamily: string
  reason?: string
}

/**
 * Check if authority compression should apply for Free users
 * Free users: Show banner when safe auto-run within Free constraints
 * Growth+: Full auto-upgrade
 */
export async function checkAuthorityCompressionV9(
  supabase: SupabaseClient,
  organizationId: string,
  actionFamily: string,
  userPlan: 'FREE' | 'PRO' | 'ENTERPRISE'
): Promise<CompressionCheckResult> {
  const service = createServiceClient()
  
  // Check if authority magic already shown
  const alreadyShown = await hasAuthorityMagicShown(supabase, organizationId, actionFamily)
  if (alreadyShown) {
    return {
      shouldShowBanner: false,
      shouldAutoRun: userPlan !== 'FREE',
      requiresUpgrade: false,
      actionFamily,
    }
  }
  
  // Check if should auto-upgrade (5 successful, non-destructive, low fragility)
  const upgradeCheck = await shouldAutoUpgradeAuthority(supabase, organizationId, actionFamily)
  
  if (!upgradeCheck.shouldUpgrade) {
    return {
      shouldShowBanner: false,
      shouldAutoRun: false,
      requiresUpgrade: false,
      actionFamily,
      reason: upgradeCheck.reason,
    }
  }
  
  // For Growth+ users: Full auto-upgrade
  if (userPlan !== 'FREE') {
    return {
      shouldShowBanner: true,
      shouldAutoRun: true,
      requiresUpgrade: false,
      actionFamily,
    }
  }
  
  // For Free users: Check if safe to auto-run within Free constraints
  // Free constraints: browser safe steps on same site up to daily cap (5/day)
  const isBrowserSafeStep = actionFamily === 'browser' || actionFamily === 'view' || actionFamily === 'read'
  
  if (isBrowserSafeStep) {
    // Check daily browser usage
    const today = new Date().toISOString().split('T')[0]
    const { count } = await service
      .from('execution_events')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', organizationId)
      .eq('action_family', 'browser')
      .gte('created_at', `${today}T00:00:00Z`)
    
    const dailyBrowserCount = count ?? 0
    const FREE_BROWSER_DAILY_LIMIT = 5
    
    if (dailyBrowserCount < FREE_BROWSER_DAILY_LIMIT) {
      // Safe to auto-run within Free limits
      return {
        shouldShowBanner: true,
        shouldAutoRun: true,
        requiresUpgrade: false,
        actionFamily,
      }
    } else {
      // Hit Free limit, require upgrade
      return {
        shouldShowBanner: true,
        shouldAutoRun: false,
        requiresUpgrade: true,
        actionFamily,
        reason: 'Daily browser limit reached',
      }
    }
  }
  
  // For non-browser steps on Free: Show banner but require upgrade
  return {
    shouldShowBanner: true,
    shouldAutoRun: false,
    requiresUpgrade: true,
    actionFamily,
    reason: 'Upgrade required for automatic handling',
  }
}

/**
 * Create upgrade_required approval when Free user hits limits
 */
export async function createUpgradeRequiredApproval(
  service: SupabaseClient,
  organizationId: string,
  actionFamily: string,
  reason: string
): Promise<string> {
  const { createApprovalRequest } = await import('@/lib/operator/approvals')
  const { computeSubjectHash } = await import('@/lib/coordination/subject-hash')
  
  const { id: approvalId } = await createApprovalRequest(service, {
    organization_id: organizationId,
    subject_type: 'authority',
    subject_fingerprint: actionFamily,
    subject_hash: computeSubjectHash('authority', actionFamily),
    approval_type: 'upgrade_required',
    requested_action_family: actionFamily,
    reason_code: 'free_limit_reached',
    reason_statement: reason.slice(0, 140),
    explanation: {
      what: 'Upgrade to continue handling automatically.',
      why: 'Free tier limits reached.',
      next: 'Upgrade in billing to enable automatic handling.',
      responsibility: 'User',
    },
  })
  
  return approvalId
}
