/**
 * GET /api/delegation/intakes
 * Auth required. Returns user's delegation intakes (pending, accepted, declined).
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const supabase = await createClient()

  const { data: link } = await supabase
    .from('delegation_links')
    .select('id')
    .eq('user_id', userId)
    .single()

  if (!link) {
    return NextResponse.json({ intakes: [] })
  }

  const { data: intakes } = await supabase
    .from('delegation_intakes')
    .select('id, responsibility_text, requester_name, requester_email, context, status, submitted_at')
    .eq('link_id', link.id)
    .order('submitted_at', { ascending: false })
    .limit(50)

  return NextResponse.json({ intakes: intakes || [] })
}
