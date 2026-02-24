/**
 * ExecutionOS v3.3 — Claim handoff code (mobile → desktop). Returns redirect_url and deletes code.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params
  if (!code) return NextResponse.json({ error: 'code required' }, { status: 400 })

  const service = createServiceClient()
  const { data: row } = await service
    .from('operator_handoff_codes')
    .select('redirect_url, expires_at')
    .eq('code', code)
    .gt('expires_at', new Date().toISOString())
    .maybeSingle()

  if (!row) return NextResponse.json({ error: 'Invalid or expired code' }, { status: 404 })

  await service.from('operator_handoff_codes').delete().eq('code', code)

  return NextResponse.json({
    redirect_url: (row as { redirect_url: string }).redirect_url,
  })
}
