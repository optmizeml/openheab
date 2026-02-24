/**
 * GET /api/user/identities — list identities for current user.
 * POST body { identityId } — set default identity.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: rows } = await supabase
      .from('identities')
      .select('id, label, is_default, created_at')
      .eq('user_id', user.id)
      .order('is_default', { ascending: false })

    const identities = (rows || []).map((r) => ({
      id: r.id,
      label: r.label || 'Default',
      isDefault: !!r.is_default,
      createdAt: r.created_at,
    }))
    return NextResponse.json({ identities })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const identityId = body?.identityId
    if (!identityId || typeof identityId !== 'string') {
      return NextResponse.json({ error: 'identityId required' }, { status: 400 })
    }

    await supabase.from('identities').update({ is_default: false }).eq('user_id', user.id)
    const { error } = await supabase
      .from('identities')
      .update({ is_default: true })
      .eq('id', identityId)
      .eq('user_id', user.id)

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message }, { status: 500 })
  }
}
