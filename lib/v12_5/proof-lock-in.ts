/**
 * V12.5 — Lock-in Through Proof
 * Track share link clicks, embed badge impressions, reference copy clicks.
 * If user shares ≥3 times: show badge "Your systems are trusted publicly."
 */

import { createServiceClient } from '@/lib/supabase/service'
import { createHash } from 'crypto'

const SHARE_BADGE_COPY = 'Your systems are trusted publicly.'
const SHARE_THRESHOLD = 3

function hashOrgId(orgId: string): string {
  return createHash('sha256').update(orgId).digest('hex').slice(0, 16)
}

/**
 * Track share link click (call from share link handler).
 */
export async function trackShareLinkClick(organizationId: string): Promise<void> {
  const service = createServiceClient()
  const orgIdHash = hashOrgId(organizationId)
  try {
    await service
      .from('growth_events')
      .insert({
        org_id_hash: orgIdHash,
        event_type: 'share_opened',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Best-effort; ignore
  }
}

/**
 * Track embed badge impression (call from embed render).
 */
export async function trackEmbedBadgeImpression(organizationId: string): Promise<void> {
  const service = createServiceClient()
  const orgIdHash = hashOrgId(organizationId)
  try {
    await service
      .from('growth_events')
      .insert({
        org_id_hash: orgIdHash,
        event_type: 'embed_loaded',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Best-effort; ignore
  }
}

/**
 * Track reference copy click (call when executionos://ref/... is clicked).
 */
export async function trackReferenceCopyClick(organizationId: string): Promise<void> {
  const service = createServiceClient()
  const orgIdHash = hashOrgId(organizationId)
  try {
    await service
      .from('growth_events')
      .insert({
        org_id_hash: orgIdHash,
        event_type: 'share_opened',
        created_at: new Date().toISOString(),
      })
  } catch {
    // Best-effort; ignore
  }
}

/**
 * Should show public trust badge? (user shared ≥3 times).
 */
export async function shouldShowPublicTrustBadge(organizationId: string): Promise<{
  show: boolean
  copy: string
}> {
  const service = createServiceClient()
  const orgIdHash = hashOrgId(organizationId)

  let shareCount: number | null = 0
  try {
    const { count } = await service
      .from('growth_events')
      .select('id', { count: 'exact', head: true })
      .eq('org_id_hash', orgIdHash)
      .in('event_type', ['share_copied', 'share_opened'])
    shareCount = count
  } catch {
    shareCount = 0
  }

  return {
    show: (shareCount ?? 0) >= SHARE_THRESHOLD,
    copy: SHARE_BADGE_COPY,
  }
}
