/**
 * V10 — First 60 Seconds Optimization
 * Make the first command nearly guaranteed to result in something meaningful
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

export interface OnboardingSuggestion {
  text: string
  category: 'billing' | 'inbox' | 'support' | 'dev' | 'browser'
  requires_connector?: string
  requires_browser?: boolean
}

/**
 * Get smart pre-suggestions for new solo user
 */
export async function getOnboardingSuggestions(
  supabase: SupabaseClient,
  organizationId: string
): Promise<OnboardingSuggestion[]> {
  const service = createServiceClient()
  
  // Check org state
  const { data: connectors } = await service
    .from('org_connections')
    .select('provider')
    .eq('organization_id', organizationId)
    .eq('status', 'active')
  
  const { data: browserDevice } = await service
    .from('sidecar_device_registrations')
    .select('device_id')
    .eq('organization_id', organizationId)
    .in('device_type', ['browser', 'chrome_extension', 'edge_extension', 'firefox_extension'])
    .is('revoked_at', null)
    .limit(1)
    .maybeSingle()
  
  const hasConnectors = (connectors?.length ?? 0) > 0
  const hasStripe = connectors?.some((c) => c.provider === 'stripe') ?? false
  const hasGmail = connectors?.some((c) => c.provider === 'gmail') ?? false
  const hasZendesk = connectors?.some((c) => c.provider === 'zendesk') ?? false
  const hasBrowser = !!browserDevice
  
  const suggestions: OnboardingSuggestion[] = []
  
  // If no connections: show high-probability suggestions
  if (!hasConnectors) {
    suggestions.push(
      { text: 'Fix billing alignment', category: 'billing', requires_connector: 'stripe' },
      { text: 'Clean my inbox', category: 'inbox', requires_connector: 'gmail' },
      { text: 'Close open support tickets', category: 'support', requires_connector: 'zendesk' },
      { text: 'Fix failing tests', category: 'dev' }
    )
  } else {
    // If Stripe connected
    if (hasStripe) {
      suggestions.push(
        { text: 'Keep billing aligned', category: 'billing' },
        { text: 'Resolve payment issues', category: 'billing' }
      )
    }
    
    // If Gmail connected
    if (hasGmail) {
      suggestions.push(
        { text: 'Clean my inbox', category: 'inbox' },
        { text: 'Archive old emails', category: 'inbox' }
      )
    }
    
    // If Zendesk connected
    if (hasZendesk) {
      suggestions.push(
        { text: 'Close open support tickets', category: 'support' },
        { text: 'Tag urgent tickets', category: 'support' }
      )
    }
  }
  
  // If paired extension
  if (hasBrowser) {
    suggestions.push(
      { text: 'Organize this page', category: 'browser', requires_browser: true },
      { text: 'Handle this tab', category: 'browser', requires_browser: true }
    )
  }
  
  // Always include dev suggestion if no specific connectors
  if (!hasConnectors || suggestions.length < 4) {
    suggestions.push({ text: 'Fix failing tests', category: 'dev' })
  }
  
  return suggestions.slice(0, 4) // Max 4 suggestions
}

/**
 * Track suggestion clicked
 */
export async function trackSuggestionClicked(
  supabase: SupabaseClient,
  organizationId: string,
  suggestion: OnboardingSuggestion
): Promise<void> {
  await recordGrowthEvent(supabase, organizationId, 'suggestion_clicked').catch(() => {})
}

/**
 * First Command Shield: If first command fails into clarify,
 * show ONE best guess provider instead of generic clarification
 */
export async function getFirstCommandShieldAction(
  supabase: SupabaseClient,
  organizationId: string,
  commandText: string
): Promise<{ action: 'connect_provider'; provider: string } | null> {
  const service = createServiceClient()
  
  // Check if user has any connectors
  const { count } = await service
    .from('org_connections')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', organizationId)
    .eq('status', 'active')
  
  if ((count ?? 0) > 0) {
    return null // User has connectors, no shield needed
  }
  
  // Detect best guess provider from command text
  const textLower = commandText.toLowerCase()
  
  if (textLower.includes('billing') || textLower.includes('payment') || textLower.includes('stripe') || textLower.includes('invoice')) {
    return { action: 'connect_provider', provider: 'stripe' }
  }
  
  if (textLower.includes('email') || textLower.includes('inbox') || textLower.includes('gmail') || textLower.includes('mail')) {
    return { action: 'connect_provider', provider: 'gmail' }
  }
  
  if (textLower.includes('ticket') || textLower.includes('support') || textLower.includes('zendesk')) {
    return { action: 'connect_provider', provider: 'zendesk' }
  }
  
  if (textLower.includes('issue') || textLower.includes('jira')) {
    return { action: 'connect_provider', provider: 'jira' }
  }
  
  if (textLower.includes('code') || textLower.includes('github') || textLower.includes('pr')) {
    return { action: 'connect_provider', provider: 'github' }
  }
  
  // Default to Stripe (most common for solo users)
  return { action: 'connect_provider', provider: 'stripe' }
}
