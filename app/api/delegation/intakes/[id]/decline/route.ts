/**
 * POST /api/delegation/intakes/[id]/decline
 * Auth required. Decline intake. Idempotent. Cannot decline if already approved.
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { checkRateLimit } from '@/lib/rate-limit'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { allowed, retryAfter } = await checkRateLimit({ scope: 'delegation_approve', request, userId })
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.', retryAfter },
      { status: 429, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : undefined }
    )
  }

  const supabase = createClient()

  const { data: intake } = await supabase
    .from('delegation_intakes')
    .select('id, link_id, status')
    .eq('id', params.id)
    .single()

  if (!intake) {
    return NextResponse.json({ error: 'Intake not found' }, { status: 404 })
  }

  const { data: link } = await supabase
    .from('delegation_links')
    .select('user_id')
    .eq('id', intake.link_id)
    .single()

  if (!link || link.user_id !== userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  if (intake.status === 'approved' || intake.status === 'accepted') {
    return NextResponse.json({ error: 'Already approved.' }, { status: 409 })
  }

  if (intake.status === 'declined') {
    return NextResponse.json({ ok: true })
  }

  const now = new Date().toISOString()
  await supabase
    .from('delegation_intakes')
    .update({ status: 'declined', declined_at: now })
    .eq('id', params.id)

  return NextResponse.json({ ok: true })
}
