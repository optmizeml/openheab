/**
 * ENROLLMENT PACK API — Public Endpoint
 * 
 * Returns enrollment pack for counterparty.
 * No auth required (public document).
 */

import { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const fingerprint = searchParams.get('fingerprint')
    const orgId = searchParams.get('org')

    if (!fingerprint || !orgId) {
      return respondError('Missing fingerprint or org parameter', 400)
    }

    const supabase = await createClient()

    // Get latest pack
    const { data: pack } = await supabase
      .from('enrollment_packs')
      .select('pack_content, generated_at')
      .eq('organization_id', orgId)
      .eq('counterparty_fingerprint', fingerprint)
      .order('generated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!pack) {
      return respondError('Enrollment pack not found', 404)
    }

    return new Response(JSON.stringify(pack.pack_content, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  } catch (error: any) {
    console.error('[Enrollment Pack] Failed:', error)
    return respondError(error.message || 'Failed to retrieve enrollment pack', 500)
  }
}
