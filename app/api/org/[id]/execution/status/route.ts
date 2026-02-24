/**
 * EXECUTION RELIABILITY — Org execution status (INTERNAL_UI)
 * Per-plane counts, pending finishes, sidecar/runtime devices. No secrets.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getExecutionStatus } from '@/lib/execution/org-status'
import { respondError } from '@/lib/protocol/respond'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return respondError('Unauthorized', 401)
    }

    const { id: organizationId } = await params

    const { data: orgMember } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    if (!orgMember) {
      return respondError('Organization not found or access denied', 403)
    }

    const status = await getExecutionStatus(supabase, organizationId)
    return NextResponse.json(status)
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
