export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { randomBytes } from 'crypto'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * POST /api/delegation/link
 * Auth required. Creates or returns user's delegation link.
 * Returns: { slug, url }
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: existing } = await supabase
    .from('delegation_links')
    .select('slug')
    .eq('user_id', user.id)
    .single()

  if (existing?.slug) {
    const base = process.env.NEXT_PUBLIC_APP_URL || request.headers.get('origin') || ''
    return NextResponse.json({
      slug: existing.slug,
      url: `${base.replace(/\/$/, '')}/assign/${existing.slug}`,
    })
  }

  const slug = randomBytes(8).toString('hex')
  const { error } = await supabase
    .from('delegation_links')
    .insert({ user_id: user.id, slug })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const base = process.env.NEXT_PUBLIC_APP_URL || request.headers.get('origin') || ''
  return NextResponse.json({
    slug,
    url: `${base.replace(/\/$/, '')}/assign/${slug}`,
  })
}
