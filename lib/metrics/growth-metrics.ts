/**
 * ExecutionOS V5.2 — Growth metrics. No PII. Minimal analytics.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash } from 'crypto'

export type GrowthEventType =
  | 'first_command_attempted'
  | 'first_command_completed'
  | 'approval_shown'
  | 'approval_approved'
  | 'authority_granted'
  | 'upgrade_prompt_shown'
  | 'upgrade_clicked'
  | 'share_link_copied'
  | 'embed_loaded'
  | 'suggestion_clicked' // V7
  | 'authority_magic_shown' // V7
  | 'first_command_success' // V7
  | 'weekly_return_rate' // V7
  | 'first_command_started' // V9
  | 'first_command_outcome' // V9
  | 'approval_created' // V9
  | 'approval_denied' // V9
  | 'task_executed' // V9
  | 'task_blocked_reason' // V9
  | 'share_copied' // V9
  | 'share_opened' // V9
  | 'proof_page_viewed' // V13
  | 'proof_share_clicked' // V13
  | 'proof_landing_click' // V13
  | 'embed_impression' // V13
  | 'embed_click' // V13
  | 'referral_visit' // V13
  | 'referral_signup' // V13
  | 'referral_activation' // V13
  | 'landing_scroll_depth' // V13
  | 'landing_try_free_clicked' // V13
  | 'onboarding_viewed' // V13.1
  | 'connect_prompt_shown' // V13.1
  | 'connect_completed' // V13.1
  | 'command_auto_resumed' // V13.1
  | 'first_success_banner_shown' // V13.1
  | 'proof_modal_opened' // V13.1
  | 'proof_shared' // V13.1
  | 'referral_link_generated' // V13.1
  | 'solo_autofix_suggested' // V13.3
  | 'solo_autofix_approved' // V13.3
  | 'solo_autofix_dismissed' // V13.3
  | 'solo_autofix_success' // V13.3
  | 'routine_run_no_action' // V13.4
  | 'routine_run_created_approval' // V13.4
  | 'routine_run_executed' // V13.4
  | 'routine_run_blocked' // V13.4
  | 'routine_run_failed' // V13.4
  | 'routine_template_shared' // V13.5
  | 'template_install_auto_resumed' // V13.5
  | 'template_install_started' // V13.6
  | 'template_directory_viewed' // V13.6
  | 'template_directory_install_clicked' // V13.6
  | 'pack_directory_viewed' // V13.7
  | 'pack_directory_install_clicked' // V13.7
  | 'pack_shared' // V13.7
  | 'pack_install_started' // V13.7
  | 'pack_install_auto_resumed' // V13.7
  | 'pack_install_succeeded' // V13.7
  | 'pack_install_failed' // V13.7
  | 'pack_featured_clicked' // V13.8
  | 'pack_trending_clicked' // V13.8
  | 'pack_search_clicked' // V13.8
  | 'pack_install_connect_required' // V13.8 funnel
  | 'pack_install_needs_choice' // V13.8 funnel
  | 'authority_auto_escalated' // V13.8 routine confirm_once → auto
  | 'system_autodetect_success' // V12.3
  | 'system_autofill_success' // V12.3
  | 'system_selection_completed' // operator

function hashOrgId(orgId: string): string {
  return createHash('sha256').update(orgId).digest('hex').slice(0, 16)
}

/**
 * Record growth event. No PII stored.
 */
export async function recordGrowthEvent(
  supabase: SupabaseClient,
  organizationId: string,
  eventType: GrowthEventType
): Promise<void> {
  const orgIdHash = hashOrgId(organizationId)
  try {
    await supabase
      .from('growth_events')
      .insert({
        org_id_hash: orgIdHash,
        event_type: eventType,
        created_at: new Date().toISOString(),
      })
  } catch {
    // Silently fail if table doesn't exist yet
  }
}
