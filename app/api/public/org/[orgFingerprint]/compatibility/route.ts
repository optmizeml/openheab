/**
 * PUBLIC — Compatibility contract endpoint (no auth required).
 * Returns machine-readable behavior contract derived from operational history.
 * Passive, verifiable, optional.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { computeCompatibilityContract } from '@/lib/compatibility/compute'
import { deriveOrgFingerprint } from '@/lib/reputation/compute'
import { getCachedCompatibility, setCachedCompatibility } from '@/lib/cache/public-endpoint-cache'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'
import {
  PROTOCOL_VERSION,
  PROTOCOL_SEMANTICS,
  PROTOCOL_STABILITY,
  PROTOCOL_VERSION_HEADER,
  PROTOCOL_SEMANTICS_HEADER,
  PROTOCOL_STABILITY_HEADER,
} from '@/lib/protocol/version'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const
export const dynamic = 'force-dynamic'

/**
 * Resolve organization_id from org fingerprint.
 */
async function resolveOrgIdFromFingerprint(
  supabase: ReturnType<typeof createServiceClient>,
  orgFingerprint: string
): Promise<string | null> {
  // Try cache first
  const { data: cached } = await supabase
    .from('org_reputation_cache')
    .select('computed_at')
    .eq('org_fingerprint', orgFingerprint)
    .maybeSingle()

  if (cached) {
    // Get orgs from recent events
    const { data: recentOrgs } = await supabase
      .from('execution_events')
      .select('organization_id')
      .order('created_at', { ascending: false })
      .limit(100)

    const uniqueOrgs = new Set((recentOrgs ?? []).map((e: any) => e.organization_id))
    for (const orgId of Array.from(uniqueOrgs)) {
      const fp = deriveOrgFingerprint(orgId)
      if (fp === orgFingerprint) {
        return orgId
      }
    }
  }

  // Fallback: check all orgs
  const { data: orgs } = await supabase.from('organizations').select('id').limit(1000)
  if (!orgs) return null

  for (const org of orgs) {
    const fp = deriveOrgFingerprint(org.id)
    if (fp === orgFingerprint) {
      return org.id
    }
  }
  return null
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ orgFingerprint: string }> }
) {
  try {
    const { orgFingerprint } = await params
    
    // Check cache first
    const cached = getCachedCompatibility(orgFingerprint)
    if (cached) {
      return NextResponse.json(cached, {
        headers: {
          'Cache-Control': 'public, max-age=120',
          'Content-Type': 'application/json',
          'X-Cache': 'HIT',
          [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
          [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
          [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
        },
      })
    }
    
    const supabase = createServiceClient()

    // Resolve org_id from fingerprint
    const organizationId = await resolveOrgIdFromFingerprint(supabase, orgFingerprint)
    if (!organizationId) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 })
    }

    // Compute compatibility contract
    const contract = await computeCompatibilityContract(supabase, organizationId)
    
    // Cache result
    setCachedCompatibility(orgFingerprint, contract)

    return NextResponse.json(contract, {
      headers: {
        'Cache-Control': 'public, max-age=120',
        'Content-Type': 'application/json',
        'X-Cache': 'MISS',
        [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
        [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
        [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
      },
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
