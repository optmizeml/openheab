/**
 * DEPENDENCY PROPAGATION LAYER - Network Trust Effect
 *
 * PHASE 5: If multiple trusted systems rely on same attestation, increase acceptance confidence.
 */

import { createClient } from '@/lib/supabase/server'

export interface NetworkTrustBoostResult {
  boost: number // 0..1 added to base confidence
  relyingSystemCount: number
  trustedSystemCount: number
  message?: string
}

/**
 * Record that a system relied on an attestation (for network effect)
 */
export async function recordAttestationReliance(
  attestationId: string,
  systemName: string,
  workflowName?: string
): Promise<void> {
  const supabase = await createClient()

  await supabase.from('attestation_reliance_counts').upsert(
    {
      attestation_id: attestationId,
      system_name: systemName,
      workflow_name: workflowName ?? null,
      relied_at: new Date().toISOString(),
    },
    { onConflict: 'attestation_id,system_name,workflow_name' }
  )
}

/**
 * Compute network trust boost: more trusted systems relying on same attestation => higher confidence
 */
export async function calculateNetworkTrustBoost(
  attestationId: string,
  trustedSystems: string[] = []
): Promise<NetworkTrustBoostResult> {
  const supabase = await createClient()

  const { data: rows } = await supabase
    .from('attestation_reliance_counts')
    .select('system_name')
    .eq('attestation_id', attestationId)

  const relyingSystems = [...new Set((rows ?? []).map((r: any) => r.system_name))]
  const relyingCount = relyingSystems.length
  const trustedCount = relyingSystems.filter((s) => trustedSystems.includes(s)).length

  // Boost: 0 if no one relies, up to ~0.15 (15% confidence boost) when multiple trusted systems rely
  const boost = Math.min(0.15, (relyingCount * 0.02) + (trustedCount * 0.03))

  return {
    boost,
    relyingSystemCount: relyingCount,
    trustedSystemCount: trustedCount,
    message:
      relyingCount > 0
        ? `${relyingCount} system(s) rely on this attestation; ${trustedCount} trusted. Confidence boost: +${(boost * 100).toFixed(0)}%`
        : undefined,
  }
}
