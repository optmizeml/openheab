/**
 * PUBLIC — Operational reputation endpoint (no auth required).
 * Returns factual, verifiable reputation metrics derived from protocol history.
 * No PII, no marketing, cacheable.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { computeOperationalReputation } from '@/lib/reputation/compute'
import { getCachedReputation, setCachedReputation } from '@/lib/cache/public-endpoint-cache'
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
 * Uses cache table which stores org_fingerprint -> can derive org_id from reputation cache payload if needed,
 * or we can check network_edges/execution_events for org_id and verify fingerprint matches.
 */
async function resolveOrgIdFromFingerprint(
  supabase: ReturnType<typeof createServiceClient>,
  orgFingerprint: string
): Promise<string | null> {
  // Try cache first (may have org_id in payload or we can derive from recent events)
  const { data: cached } = await supabase
    .from('org_reputation_cache')
    .select('computed_at')
    .eq('org_fingerprint', orgFingerprint)
    .maybeSingle()
  
  if (cached) {
    // Cache exists, try to find org_id from recent execution events
    // Get a sample event and verify fingerprint matches
    const { data: sampleEvent } = await supabase
      .from('execution_events')
      .select('organization_id')
      .order('created_at', { ascending: false })
      .limit(1000)
      .maybeSingle()
    
    if (sampleEvent) {
      const { deriveOrgFingerprint } = await import('@/lib/reputation/compute')
      // Check a few orgs from recent events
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
  }
  
  // Fallback: check all orgs (expensive but rare)
  const { data: orgs } = await supabase.from('organizations').select('id').limit(1000)
  if (!orgs) return null

  const { deriveOrgFingerprint } = await import('@/lib/reputation/compute')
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
    
    // Check in-memory cache first
    const cachedMem = getCachedReputation(orgFingerprint)
    if (cachedMem) {
      return NextResponse.json(cachedMem, {
        headers: {
          'Cache-Control': 'public, max-age=300',
          'Content-Type': 'application/json',
          'X-Cache': 'HIT',
          [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
          [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
          [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
        },
      })
    }
    
    const supabase = createServiceClient()

    // Check DB cache
    const { data: cached } = await supabase
      .from('org_reputation_cache')
      .select('payload_json, expires_at')
      .eq('org_fingerprint', orgFingerprint)
      .maybeSingle()

    if (cached && new Date(cached.expires_at) > new Date()) {
      setCachedReputation(orgFingerprint, cached.payload_json)
      return NextResponse.json(cached.payload_json, {
        headers: {
          'Cache-Control': 'public, max-age=300',
          'Content-Type': 'application/json',
          'X-Cache': 'MISS',
          [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
          [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
          [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
        },
      })
    }

    // Resolve org_id from fingerprint
    const organizationId = await resolveOrgIdFromFingerprint(supabase, orgFingerprint)
    if (!organizationId) {
      return NextResponse.json(
        { error: 'Not found' },
        {
          status: 404,
          headers: {
            'Cache-Control': 'public, max-age=300',
            'Content-Type': 'application/json',
          },
        }
      )
    }

    // Compute reputation
    const reputation = await computeOperationalReputation(supabase, organizationId)

    // Cache result
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString()
    try {
      await supabase
        .from('org_reputation_cache')
        .upsert(
          {
            org_fingerprint: orgFingerprint,
            payload_json: reputation,
            expires_at: expiresAt,
            computed_at: new Date().toISOString(),
          },
          { onConflict: 'org_fingerprint' }
        )
    } catch {
      // Best-effort cache write
    }

    // Cache in memory and DB
    setCachedReputation(orgFingerprint, reputation)
    
    return NextResponse.json(reputation, {
      headers: {
        'Cache-Control': 'public, max-age=300',
        'Content-Type': 'application/json',
        'X-Cache': 'MISS',
        [PROTOCOL_VERSION_HEADER]: PROTOCOL_VERSION,
        [PROTOCOL_SEMANTICS_HEADER]: PROTOCOL_SEMANTICS,
        [PROTOCOL_STABILITY_HEADER]: PROTOCOL_STABILITY,
      },
    })
  } catch {
    return NextResponse.json(
      { error: 'Unavailable' },
      {
        status: 500,
        headers: {
          'Cache-Control': 'public, max-age=300',
          'Content-Type': 'application/json',
        },
      }
    )
  }
}
