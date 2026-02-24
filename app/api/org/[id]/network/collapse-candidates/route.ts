/**
 * GET /api/org/[id]/network/collapse-candidates (INTERNAL_UI)
 * Subjects where local workflows likely redundant.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { listCollapseCandidates } from '@/lib/network/collapse-candidates'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)
    const supabase = await createClient()
    const candidates = await listCollapseCandidates(supabase, organizationId)
    return NextResponse.json({
      candidates,
      recommendation:
        candidates.length > 0
          ? 'This interaction can run without local workflow logic.'
          : null,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
