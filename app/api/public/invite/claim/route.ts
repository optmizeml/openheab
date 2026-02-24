/**
 * PUBLIC INVITE — Claim invite and join org (auth required)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { createHmac } from 'crypto'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

const INVITE_SECRET = process.env.INVITE_SECRET || process.env.ONBOARD_PAIRING_SECRET || 'default-secret-change-me'

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({}))
    const inviteId = (body.invite_id || body.inviteId) as string
    const token = (body.token || '') as string

    if (!inviteId || !token) {
      return NextResponse.json({ error: 'invite_id and token required' }, { status: 400 })
    }

    const serviceSupabase = createServiceClient()

    // Fetch invite
    const { data: invite } = await serviceSupabase
      .from('public_invites')
      .select('*')
      .eq('id', inviteId)
      .maybeSingle()

    if (!invite) {
      return NextResponse.json({ error: 'Invite not found', error_code: 'INVITE_NOT_FOUND' }, { status: 404 })
    }

    // Check expiration
    if (new Date(invite.expires_at) < new Date()) {
      return NextResponse.json({ error: 'Invite expired', error_code: 'INVITE_EXPIRED' }, { status: 410 })
    }

    // Check if already claimed
    if (invite.claimed_at) {
      return NextResponse.json({ error: 'Invite already claimed', error_code: 'INVITE_ALREADY_CLAIMED' }, { status: 409 })
    }

    // Verify token
    const expectedToken = createHmac('sha256', INVITE_SECRET)
      .update(invite.id + invite.organization_id + invite.expires_at)
      .digest('hex')
      .slice(0, 32)

    if (token !== expectedToken) {
      return NextResponse.json({ error: 'Invalid token', error_code: 'INVALID_TOKEN' }, { status: 403 })
    }

    // Check if user already in org
    const { data: existingMember } = await serviceSupabase
      .from('organization_members')
      .select('user_id')
      .eq('organization_id', invite.organization_id)
      .eq('user_id', user.id)
      .maybeSingle()

    if (existingMember) {
      // Already a member, just mark invite as claimed
      await serviceSupabase
        .from('public_invites')
        .update({
          claimed_at: new Date().toISOString(),
          claimed_by_user_id: user.id,
        })
        .eq('id', inviteId)

      return NextResponse.json({ ok: true, already_member: true })
    }

    // Add user to org
    await serviceSupabase.from('organization_members').insert({
      organization_id: invite.organization_id,
      user_id: user.id,
      role: 'member',
      joined_at: new Date().toISOString(),
    })

    // Mark invite as claimed
    await serviceSupabase
      .from('public_invites')
      .update({
        claimed_at: new Date().toISOString(),
        claimed_by_user_id: user.id,
      })
      .eq('id', inviteId)

    return NextResponse.json({
      ok: true,
      organization_id: invite.organization_id,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
