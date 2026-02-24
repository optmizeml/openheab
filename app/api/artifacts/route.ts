/**
 * Public Artifacts API
 * POST: create artifact (receipt/brief/before_after) — redacted payload only.
 */
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { sanitizePublicArtifact } from '@/lib/artifacts/public-allowlist'
import { checkRateLimit } from '@/lib/rate-limit'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

const VALID_TYPES = ['receipt', 'brief', 'before_after'] as const
const ARTIFACT_PAYLOAD_MAX = 30 * 1024 // 30kb

const createArtifactSchema = z.object({
  type: z.enum(['receipt', 'brief', 'before_after']),
  payload: z.record(z.unknown()).optional(),
}).passthrough()

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { allowed, retryAfter } = await checkRateLimit({ scope: 'artifacts', request, userId })
  if (!allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please try again later.', retryAfter },
      { status: 429, headers: retryAfter ? { 'Retry-After': String(retryAfter) } : undefined }
    )
  }

  let body: Record<string, unknown> = {}
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = createArtifactSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid type: receipt, brief, or before_after' }, { status: 400 })
  }

  const rawPayload = (parsed.data.payload ?? parsed.data) as Record<string, unknown>
  const payloadStr = JSON.stringify(rawPayload)
  if (payloadStr.length > ARTIFACT_PAYLOAD_MAX) {
    return NextResponse.json({ error: 'Payload too large' }, { status: 400 })
  }

  const payload = sanitizePublicArtifact(parsed.data.type, rawPayload)

  const supabase = createClient()
  const base = process.env.NEXT_PUBLIC_APP_URL ?? request.headers.get('origin') ?? ''

  const { data, error } = await supabase
    .from('public_artifacts')
    .insert({
      user_id: userId,
      type: parsed.data.type,
      payload_json: payload,
      public_url: 'shared', // marks as shareable; URL derived from id
    })
    .select('id')
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const publicUrl = `${base.replace(/\/$/, '')}/r/${parsed.data.type.replace('_', '-')}/${data.id}`
  await supabase
    .from('public_artifacts')
    .update({ public_url: publicUrl })
    .eq('id', data.id)

  return NextResponse.json({ id: data.id, public_url: publicUrl })
}
