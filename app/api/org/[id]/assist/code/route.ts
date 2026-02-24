/**
 * V14 — Create a short-lived pairing code for Assist desktop app
 * Auth: org membership. Response: code + expires_in (no secrets).
 */

import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireOrgMembership } from '@/lib/execution-connectors/auth-helpers'
import { sanitizeResponse, assertNoLeak } from '@/lib/v12_3/data-integrity'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

const CODE_TTL_SECONDS = 300
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateCode(length: number): string {
  let s = ''
  const bytes = new Uint8Array(length)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes)
  }
  for (let i = 0; i < length; i++) s += CODE_CHARS[bytes[i]! % CODE_CHARS.length]
  return s
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: orgId } = await params
    const { userId } = await requireOrgMembership(orgId)
    const supabase = createServiceClient()

    const code = generateCode(8)
    const expiresAt = new Date(Date.now() + CODE_TTL_SECONDS * 1000)

    await supabase.from('assist_pairing_codes').insert({
      code,
      org_id: orgId,
      user_id: userId,
      expires_at: expiresAt.toISOString(),
    })

    const out = sanitizeResponse({
      code,
      expires_in_seconds: CODE_TTL_SECONDS,
    } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 200, headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Failed'
    const out = sanitizeResponse({ error: message, error_code: 'SERVER_ERROR' } as Record<string, unknown>)
    assertNoLeak(out)
    return NextResponse.json(out, { status: 500, headers: { 'Cache-Control': 'no-store' } })
  }
}
