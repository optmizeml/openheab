/**
 * Operational Profile API
 * GET: returns profile or defaults
 * POST: updates profile (validates payload)
 */
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { checkRateLimit } from '@/lib/rate-limit'
import { DEFAULT_PROFILE, generatePosBrief } from '@/lib/profile/operational-profile'
import type { OperationalProfile } from '@/lib/profile/operational-profile'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' as const

export const dynamic = 'force-dynamic'

const VALID_STYLES = ['direct', 'warm', 'concise', 'detailed'] as const
const VALID_RISK = ['low', 'medium', 'high'] as const
const VALID_PROOF = ['standard', 'strict'] as const

function validatePayload(body: Record<string, unknown>): Partial<OperationalProfile> | null {
  const out: Record<string, unknown> = {}
  if (typeof body.timezone === 'string' && body.timezone.length <= 64) out.timezone = body.timezone
  if (body.working_hours && typeof body.working_hours === 'object') {
    const wh = body.working_hours as Record<string, unknown>
    const days = Array.isArray(wh.days) ? wh.days.filter((d) => typeof d === 'number') : undefined
    const start = typeof wh.start === 'string' ? wh.start : undefined
    const end = typeof wh.end === 'string' ? wh.end : undefined
    if (days || start || end) {
      out.working_hours = {
        days: days ?? DEFAULT_PROFILE.working_hours.days,
        start: start ?? DEFAULT_PROFILE.working_hours.start,
        end: end ?? DEFAULT_PROFILE.working_hours.end,
      }
    }
  }
  if (VALID_STYLES.includes(body.communication_style as any)) out.communication_style = body.communication_style
  if (VALID_RISK.includes(body.risk_tolerance as any)) out.risk_tolerance = body.risk_tolerance
  if (VALID_PROOF.includes(body.default_proof_level as any)) out.default_proof_level = body.default_proof_level
  if (body.approval_policy && typeof body.approval_policy === 'object') {
    const ap = body.approval_policy as Record<string, unknown>
    out.approval_policy = {
      payments: ap.payments === true,
      browser: typeof ap.browser === 'string' ? ap.browser : 'mode',
      connectors: typeof ap.connectors === 'string' ? ap.connectors : 'jit',
    }
  }
  if (Array.isArray(body.priorities_ranked) && body.priorities_ranked.length === 5) {
    out.priorities_ranked = body.priorities_ranked.filter((p) => typeof p === 'string').slice(0, 5)
  }
  if (body.top_context && typeof body.top_context === 'object') {
    const tc = body.top_context as Record<string, unknown>
    out.top_context = {
      role: typeof tc.role === 'string' ? tc.role : undefined,
      primary_goals: Array.isArray(tc.primary_goals) ? tc.primary_goals.filter((g) => typeof g === 'string') : undefined,
      common_tools: Array.isArray(tc.common_tools) ? tc.common_tools.filter((t) => typeof t === 'string') : undefined,
    }
  }
  return Object.keys(out).length > 0 ? (out as Partial<OperationalProfile>) : null
}

export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const supabase = createClient()
  const { data } = await supabase
    .from('operational_profiles')
    .select('*')
    .eq('user_id', userId)
    .single()

  if (!data) {
    return NextResponse.json(DEFAULT_PROFILE)
  }

  const profile: OperationalProfile = {
    ...DEFAULT_PROFILE,
    ...data,
    working_hours: (data.working_hours as any) || DEFAULT_PROFILE.working_hours,
    approval_policy: (data.approval_policy as any) || DEFAULT_PROFILE.approval_policy,
    top_context: (data.top_context as any) || DEFAULT_PROFILE.top_context,
    priorities_ranked: (data.priorities_ranked as string[]) || DEFAULT_PROFILE.priorities_ranked,
  }
  return NextResponse.json(profile)
}

export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  const { allowed, retryAfter } = await checkRateLimit({ scope: 'profile', request, userId })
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

  const updates = validatePayload(body)
  if (!updates) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 })
  }

  const supabase = createClient()
  const { data: existing } = await supabase
    .from('operational_profiles')
    .select('*')
    .eq('user_id', userId)
    .single()

  const merged = existing
    ? { ...existing, ...updates }
    : { user_id: userId, ...DEFAULT_PROFILE, ...updates }

  const posBrief = generatePosBrief(merged as OperationalProfile)
  const row = {
    user_id: userId,
    timezone: merged.timezone,
    working_hours: merged.working_hours,
    communication_style: merged.communication_style,
    risk_tolerance: merged.risk_tolerance,
    approval_policy: merged.approval_policy,
    default_proof_level: merged.default_proof_level,
    priorities_ranked: merged.priorities_ranked,
    top_context: merged.top_context,
    pos_brief: posBrief,
    updated_at: new Date().toISOString(),
  }

  const { error } = await supabase
    .from('operational_profiles')
    .upsert(row, { onConflict: 'user_id' })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const { data: saved } = await supabase
    .from('operational_profiles')
    .select('*')
    .eq('user_id', userId)
    .single()

  const profile: OperationalProfile = {
    ...DEFAULT_PROFILE,
    ...saved,
    working_hours: (saved?.working_hours as any) || DEFAULT_PROFILE.working_hours,
    approval_policy: (saved?.approval_policy as any) || DEFAULT_PROFILE.approval_policy,
    top_context: (saved?.top_context as any) || DEFAULT_PROFILE.top_context,
    priorities_ranked: (saved?.priorities_ranked as string[]) || DEFAULT_PROFILE.priorities_ranked,
  }
  return NextResponse.json(profile)
}
