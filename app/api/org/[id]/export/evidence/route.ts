/**
 * ORG EXPORT — Evidence bundle export (INTERNAL_UI, admin only)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    // Check admin role
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!member || member.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const executionEventId = request.nextUrl.searchParams.get('executionEventId')
    if (!executionEventId) {
      return NextResponse.json({ error: 'executionEventId required' }, { status: 400 })
    }

    const serviceSupabase = createServiceClient()

    // Fetch feed event
    const { data: feedEvent } = await serviceSupabase
      .from('execution_feed_events')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('execution_event_id', executionEventId)
      .maybeSingle()

    if (!feedEvent) {
      return NextResponse.json({ error: 'Evidence not found' }, { status: 404 })
    }

    // Fetch receipt if available
    let receipt = null
    if (feedEvent.receipt_hash) {
      const { data: receiptData } = await serviceSupabase
        .from('execution_receipts')
        .select('*')
        .eq('receipt_hash', feedEvent.receipt_hash)
        .maybeSingle()
      receipt = receiptData
    }

    const evidence = {
      execution_event_id: executionEventId,
      verify_json: {
        human_summary: feedEvent.human_summary,
        status: feedEvent.status,
        created_at: feedEvent.created_at,
        source_type: feedEvent.source_type,
      },
      receipt_envelope: receipt ? {
        receipt_hash: receipt.receipt_hash,
        signed_at: receipt.signed_at,
        // Note: Full receipt data would be included here
      } : null,
      reference_block: `executionos://ref/${executionEventId}${feedEvent.receipt_hash ? '/' + feedEvent.receipt_hash : ''}`,
    }

    return NextResponse.json(evidence, {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'private, no-cache',
        'Content-Disposition': `attachment; filename="evidence-${executionEventId.slice(0, 8)}.json"`,
      },
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
