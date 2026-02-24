export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { checkRateLimit } from '@/lib/rate-limit'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const delegationIntakeSchema = z.object({
  slug: z.string().min(1).max(128),
  responsibility_text: z.string().min(1).max(10000),
  requester_name: z.string().max(256).optional(),
  requester_email: z.string().max(256).optional(),
  context: z.string().max(2000).optional(),
})

/**
 * POST /api/delegation/intake
 * Public: submit a responsibility for a delegation link (slug).
 */
export async function POST(request: NextRequest) {
  try {
    const { allowed, retryAfter } = await checkRateLimit({ scope: 'delegation_intake', request })
    if (!allowed) {
      return NextResponse.json(
        { error: 'Too many requests. Please try again later.', retryAfter },
        { status: 429, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : undefined }
      )
    }

    const body = await request.json()
    const parsed = delegationIntakeSchema.safeParse({
      slug: body.slug,
      responsibility_text: body.responsibility_text?.trim(),
      requester_name: body.requester_name?.trim(),
      requester_email: body.requester_email?.trim(),
      context: body.context?.trim(),
    })

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'slug and responsibility_text required, within length limits' },
        { status: 400 }
      )
    }

    const supabase = createClient()

    const { data: link, error: linkErr } = await supabase
      .from('delegation_links')
      .select('id')
      .eq('slug', parsed.data.slug)
      .single()

    if (linkErr || !link) {
      return NextResponse.json({ error: 'Delegation link not found' }, { status: 404 })
    }

    const { error: insertErr } = await supabase
      .from('delegation_intakes')
      .insert({
        link_id: link.id,
        responsibility_text: parsed.data.responsibility_text,
        requester_name: parsed.data.requester_name ?? null,
        requester_email: parsed.data.requester_email ?? null,
        context: parsed.data.context ?? null,
        status: 'pending',
      })

    if (insertErr) {
      console.error('Delegation intake insert failed:', insertErr)
      return NextResponse.json({ error: 'Failed to submit' }, { status: 500 })
    }

    return NextResponse.json({ ok: true })
  } catch (e: any) {
    console.error('Delegation intake error:', e)
    return NextResponse.json({ error: e.message || 'Failed' }, { status: 500 })
  }
}
