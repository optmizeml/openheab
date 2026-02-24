/**
 * V11 — Authority Compression (Real Magic)
 * If same subject_hash + action_family: 3+ successful executions in 7 day window → upgrade to auto mode
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'
import { isTemplateDisabled } from '@/lib/v12/template-health-monitor'
import { isStrictModeEnabled } from '@/lib/v11/health-guard'

export interface AuthorityCompressionCheck {
  shouldUpgrade: boolean
  currentMode: 'single_step' | 'auto'
  reason?: string
}

const SUCCESS_THRESHOLD = 3 // 3+ successful executions
const WINDOW_DAYS = 7 // 7 day window
const MIN_SUCCESS_RATE = 0.8 // 80% success rate minimum

/**
 * Check if authority compression should apply
 * Same subject_hash + action_family: 3+ successful executions in 7 days → upgrade to auto
 */
export async function checkAuthorityCompressionV11(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string,
  actionFamily: string,
  profileType: 'free' | 'pro' | 'enterprise'
): Promise<AuthorityCompressionCheck> {
  const service = createServiceClient()

  // Free tier: single_step only (no auto upgrade)
  if (profileType === 'free') {
    return {
      shouldUpgrade: false,
      currentMode: 'single_step',
      reason: 'Free tier: authority compression shown but not auto-executed',
    }
  }

  // Check existing authority grant
  const { data: existingGrant } = await service
    .from('operator_authority_grants')
    .select('approval_mode')
    .eq('organization_id', organizationId)
    .eq('subject_hash', subjectHash)
    .eq('action_family', actionFamily)
    .maybeSingle()

  if (existingGrant && (existingGrant as { approval_mode: string }).approval_mode === 'auto') {
    return {
      shouldUpgrade: false,
      currentMode: 'auto',
      reason: 'Already upgraded to auto mode',
    }
  }

  // Check execution history (7 day window)
  const sevenDaysAgo = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString()

  const { data: executions } = await service
    .from('execution_events')
    .select('event_type, created_at')
    .eq('organization_id', organizationId)
    .eq('subject_hash', subjectHash)
    .eq('action_family', actionFamily)
    .gte('created_at', sevenDaysAgo)
    .order('created_at', { ascending: false })

  if (!executions || executions.length < SUCCESS_THRESHOLD) {
    return {
      shouldUpgrade: false,
      currentMode: 'single_step',
      reason: `Need ${SUCCESS_THRESHOLD}+ successful executions in ${WINDOW_DAYS} days`,
    }
  }

  // Count successful vs total
  const successful = executions.filter((e) => 
    (e as { event_type: string }).event_type === 'execution_completed' ||
    (e as { event_type: string }).event_type === 'execution_succeeded'
  ).length

  const successRate = executions.length > 0 ? successful / executions.length : 0

  if (successRate < MIN_SUCCESS_RATE) {
    return {
      shouldUpgrade: false,
      currentMode: 'single_step',
      reason: `Success rate ${(successRate * 100).toFixed(0)}% below ${MIN_SUCCESS_RATE * 100}% threshold`,
    }
  }

  // V12: Check if non-destructive (required for auto mode)
  const { data: recentExecution } = await service
    .from('execution_events')
    .select('risk_level')
    .eq('organization_id', organizationId)
    .eq('subject_hash', subjectHash)
    .eq('action_family', actionFamily)
    .gte('created_at', sevenDaysAgo)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const isDestructive = (recentExecution as { risk_level?: string } | null)?.risk_level === 'high'
  if (isDestructive) {
    return {
      shouldUpgrade: false,
      currentMode: 'single_step',
      reason: 'Destructive actions cannot be auto-upgraded',
    }
  }

  // V12: Check template health (browser actions only)
  if (actionFamily === 'browser') {
    const { data: recentBrowserTask } = await service
      .from('browser_tasks')
      .select('target_system')
      .eq('organization_id', organizationId)
      .gte('created_at', sevenDaysAgo)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (recentBrowserTask) {
      const domain = (recentBrowserTask as { target_system: string }).target_system
      const templateDisabled = await isTemplateDisabled(service, domain)
      if (templateDisabled) {
        return {
          shouldUpgrade: false,
          currentMode: 'single_step',
          reason: 'Template health check failed',
        }
      }
    }
  }

  // V12: Check strict mode
  const strictMode = await isStrictModeEnabled(service, organizationId)
  if (strictMode) {
    return {
      shouldUpgrade: false,
      currentMode: 'single_step',
      reason: 'Strict mode: authority compression disabled',
    }
  }

  // All conditions met: upgrade to auto mode
  return {
    shouldUpgrade: true,
    currentMode: 'auto',
  }
}

/**
 * Apply authority compression upgrade
 */
export async function applyAuthorityCompressionV11(
  supabase: SupabaseClient,
  organizationId: string,
  subjectHash: string,
  actionFamily: string
): Promise<{ upgraded: boolean; approvalMode: 'single_step' | 'auto' }> {
  const service = createServiceClient()

  const check = await checkAuthorityCompressionV11(service, organizationId, subjectHash, actionFamily, 'pro')
  if (!check.shouldUpgrade) {
    return {
      upgraded: false,
      approvalMode: 'single_step',
    }
  }

  // Upsert authority grant with auto mode
  try {
    await service
      .from('operator_authority_grants')
      .upsert(
        {
          organization_id: organizationId,
          subject_hash: subjectHash,
          action_family: actionFamily,
          approval_mode: 'auto',
          granted_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          onConflict: 'organization_id,subject_hash,action_family',
        }
      )
  } catch {
    // Ignore if table doesn't exist
  }

  // Record growth event
  await recordGrowthEvent(service, organizationId, 'authority_granted').catch(() => {})

  return {
    upgraded: true,
    approvalMode: 'auto',
  }
}

/**
 * Show authority magic banner (once per action family)
 */
export async function shouldShowAuthorityMagicV11(
  supabase: SupabaseClient,
  organizationId: string,
  actionFamily: string
): Promise<{ shouldShow: boolean; alreadyShown: boolean }> {
  const service = createServiceClient()

  // Check if already shown
  const { data: shown } = await service
    .from('authority_magic_shown')
    .select('id')
    .eq('organization_id', organizationId)
    .eq('action_family', actionFamily)
    .maybeSingle()

  if (shown) {
    return {
      shouldShow: false,
      alreadyShown: true,
    }
  }

  // Check if authority compression applies
  const { data: grant } = await service
    .from('operator_authority_grants')
    .select('approval_mode')
    .eq('organization_id', organizationId)
    .eq('action_family', actionFamily)
    .eq('approval_mode', 'auto')
    .maybeSingle()

  if (grant) {
    // Mark as shown
    try {
      await service
        .from('authority_magic_shown')
        .insert({
          organization_id: organizationId,
          action_family: actionFamily,
          shown_at: new Date().toISOString(),
        })
    } catch {
      // Ignore if already exists
    }

    try {
      await recordGrowthEvent(service, organizationId, 'authority_magic_shown')
    } catch {
      // Best-effort; ignore
    }

    return {
      shouldShow: true,
      alreadyShown: false,
    }
  }

  return {
    shouldShow: false,
    alreadyShown: false,
  }
}
