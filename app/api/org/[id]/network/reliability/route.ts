/**
 * GET /api/org/[id]/network/reliability (INTERNAL_UI)
 * Temporal accuracy per counterparty. If accuracy > 0.97: "Operational timing stable".
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireOrgMembership, errorResponse } from '@/lib/execution-connectors/auth-helpers'
import { listReliability } from '@/lib/network/temporal-accuracy'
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
    const reliability = await listReliability(supabase, organizationId)
    return NextResponse.json({ reliability })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Error'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return errorResponse(message, 401)
    }
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
