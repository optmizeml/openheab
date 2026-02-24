/**
 * ExecutionOS v2.5 — Create desktop handoff session. 2 min TTL. No org in payload.
 */

import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const
export const dynamic = 'force-dynamic'

const CODE_LENGTH = 8
const TTL_MINUTES = 2

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const buf = randomBytes(CODE_LENGTH)
  let s = ''
  for (let i = 0; i < CODE_LENGTH; i++) s += chars[buf[i]! % chars.length]
  return s
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({})) as {
      subject_type?: string
      subject_fingerprint?: string
      intended_action?: string
    }
    const expiresAt = new Date(Date.now() + TTL_MINUTES * 60 * 1000)
    const code = generateCode()
    const service = createServiceClient()
    await service.from('desktop_handoff_sessions').insert({
      code,
      user_id: user.id,
      expires_at: expiresAt.toISOString(),
      subject_type: body.subject_type ?? null,
      subject_fingerprint: body.subject_fingerprint ?? null,
      intended_action: body.intended_action ?? null,
    })

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '')
    const connect_url = baseUrl ? `${baseUrl.replace(/\/$/, '')}/public/desktop-connect?c=${code}` : `executionos://desktop-connect?c=${code}`

    return NextResponse.json({
      code,
      connect_url,
      expires_in_seconds: TTL_MINUTES * 60,
    })
  } catch (e) {
    console.error('[DesktopHandoff]', e)
    return NextResponse.json({ error: 'Failed to create handoff' }, { status: 500 })
  }
}
