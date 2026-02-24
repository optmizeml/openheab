/**
 * RELIANCE LAYER - Revocation Stream
 * 
 * PHASE 5: Persistent revocation stream for instant invalidation
 */

import { createClient } from '@/lib/supabase/server'
import { notifyAttestationEvent } from '@/lib/attestation/webhook-delivery'

export interface RevocationEvent {
  attestationId: string
  revokedAt: string
  revocationReason: string
  organizationId: string
}

/**
 * Broadcast revocation to stream subscribers
 */
export async function broadcastRevocation(
  attestationId: string,
  revocationReason: string,
  organizationId: string
): Promise<void> {
  // Notify webhook subscribers
  await notifyAttestationEvent(organizationId, 'attestation.revoked', {
    attestationId,
    revocationReason,
    revokedAt: new Date().toISOString(),
  })

  // Revoke all reliance tokens for this attestation
  const supabase = await createClient()
  await supabase
    .from('reliance_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('attestation_id', attestationId)
    .is('revoked_at', null)
}

/**
 * Get recent revocations for stream
 */
export async function getRecentRevocations(
  since?: Date
): Promise<RevocationEvent[]> {
  const supabase = await createClient()

  let query = supabase
    .from('attestations')
    .select('id, organization_id, revoked_at, revocation_reason')
    .not('revoked_at', 'is', null)
    .order('revoked_at', { ascending: false })
    .limit(100)

  if (since) {
    query = query.gte('revoked_at', since.toISOString())
  }

  const { data } = await query

  return (data || []).map(a => ({
    attestationId: a.id,
    revokedAt: a.revoked_at,
    revocationReason: a.revocation_reason || 'Unknown',
    organizationId: a.organization_id,
  }))
}
