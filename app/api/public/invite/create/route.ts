/**
 * PUBLIC INVITE — Create one-time invite link (auth required)
 * Returns invite URL with 10 min TTL
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createHmac } from 'crypto'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

const INVITE_SECRET = process.env.INVITE_SECRET || process.env.ONBOARD_PAIRING_SECRET || 'default-secret-change-me'
const INVITE_TTL_MINUTES = 10
const MAX_INVITES_PER_DAY = 10

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    // Rate limit: check invites created today
    const serviceSupabase = createServiceClient()
    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const { count } = await serviceSupabase
      .from('public_invites')
      .select('*', { count: 'exact', head: true })
      .eq('created_by_user_id', user.id)
      .gte('created_at', todayStart.toISOString())

    if ((count || 0) >= MAX_INVITES_PER_DAY) {
      return NextResponse.json(
        { error: 'Rate limited', error_code: 'RATE_LIMITED', retryAfterSeconds: 86400 },
        { status: 429 }
      )
    }

    // Get user's org (Personal org for solo users)
    const { data: orgMember } = await supabase
      .from('organization_members')
      .select('organization_id')
      .eq('user_id', user.id)
      .limit(1)
      .maybeSingle()

    if (!orgMember) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 400 })
    }

    const organizationId = orgMember.organization_id

    // Create invite token
    const inviteId = crypto.randomUUID()
    const expiresAt = new Date(Date.now() + INVITE_TTL_MINUTES * 60 * 1000)
    const token = createHmac('sha256', INVITE_SECRET)
      .update(inviteId + organizationId + expiresAt.toISOString())
      .digest('hex')
      .slice(0, 32)

    // Store invite
    await serviceSupabase.from('public_invites').insert({
      id: inviteId,
      organization_id: organizationId,
      created_by_user_id: user.id,
      token,
      expires_at: expiresAt.toISOString(),
      claimed_at: null,
      claimed_by_user_id: null,
    })

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
    const inviteUrl = `${baseUrl}/public/invite/${inviteId}?token=${token}`

    return NextResponse.json({
      ok: true,
      invite_url: inviteUrl,
      expires_at: expiresAt.toISOString(),
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
