/**
 * ExecutionOS v3.2 — List pending operator approvals (INTERNAL_UI). No PII beyond subject_fingerprint.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { listPendingApprovals } from '@/lib/operator/approvals'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    await requireOrgMembership(organizationId)
    const supabase = await createClient()
    const service = createServiceClient()
    const limit = Math.min(Number(request.nextUrl.searchParams.get('limit')) || 50, 50)
    const list = await listPendingApprovals(service, organizationId, limit)
    return NextResponse.json(list)
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Approvals unavailable'
    if (message.includes('Unauthorized') || message.includes('Not authorized')) {
      return NextResponse.json({ error: message }, { status: 403 })
    }
    return NextResponse.json({ error: 'Approvals unavailable' }, { status: 500 })
  }
}
