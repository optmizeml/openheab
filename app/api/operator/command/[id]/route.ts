/**
 * ExecutionOS V5 — Command status. No step payloads. Calm copy only.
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
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id: commandId } = await params
    const { data: member } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()
    const organization_id = (member as { organization_id?: string } | null)?.organization_id
    if (!organization_id) return NextResponse.json({ error: 'No organization' }, { status: 403 })

    const service = createServiceClient()
    const { data: row } = await service
      .from('command_requests')
      .select('id, status, explanation, created_at, updated_at')
      .eq('id', commandId)
      .eq('organization_id', organization_id)
      .maybeSingle()

    if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const r = row as { id: string; status: string; explanation: Record<string, unknown> | null; created_at: string; updated_at: string }
    const what = (r.explanation as { what?: string } | null)?.what ?? null
    return NextResponse.json({
      command_id: r.id,
      status: r.status,
      message: what,
      updated_at: r.updated_at,
    })
  } catch (e) {
    console.error('[OperatorCommandStatus]', e)
    return NextResponse.json({ error: 'Failed' }, { status: 500 })
  }
}
