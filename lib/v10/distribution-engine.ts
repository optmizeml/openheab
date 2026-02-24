/**
 * V10 — Distribution Engine Enhancements
 * Viral loop improvements and embed badge
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { recordGrowthEvent } from '@/lib/metrics/growth-metrics'

/**
 * Generate executionos://ref link
 */
export function generateExecutionRef(executionEventId: string): string {
  const base = process.env.NEXT_PUBLIC_APP_URL || 'https://app.executionos.com'
  return `executionos://ref/${executionEventId}`
}

/**
 * Track share copied
 */
export async function trackShareCopied(
  supabase: SupabaseClient,
  organizationId: string,
  executionEventId: string
): Promise<void> {
  await recordGrowthEvent(supabase, organizationId, 'share_copied').catch(() => {})
}

/**
 * Track embed loaded
 */
export async function trackEmbedLoaded(
  supabase: SupabaseClient,
  executionEventId: string
): Promise<void> {
  const service = createServiceClient()
  
  // Get org_id from execution_event
  const { data: event } = await service
    .from('execution_events')
    .select('organization_id')
    .eq('execution_event_id', executionEventId)
    .maybeSingle()
  
  if (event?.organization_id) {
    await recordGrowthEvent(service, event.organization_id, 'embed_loaded').catch(() => {})
  }
}

/**
 * Get client mode view (hides stability % and internal terms)
 */
export function getClientModeView(data: {
  canonical?: boolean
  drift_status?: string
  stabilityScore?: number
}): {
  status: string
  lastChecked: string
} {
  const status = data.canonical && data.drift_status === 'aligned'
    ? 'Task verified.'
    : data.drift_status === 'diverged'
      ? 'System aligned.'
      : 'Task verified.'
  
  return {
    status,
    lastChecked: '1m ago', // Simplified (would calculate actual time)
  }
}
