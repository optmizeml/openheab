/**
 * Browser page introspection API.
 * GET: return current page introspection for the user's paired browser session (url, title, inputs, CTAs, login indicators).
 * POST: extension/Playwright pushes introspection for the paired session (auth-guarded).
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/api-utils/auth'
import { createClient } from '@/lib/supabase/server'
import { getDefaultIdentity } from '@/lib/executeos/identity/vault'
import type { PageIntrospection } from '@/lib/browser/plan/page-introspection'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

function parseIntrospectionBody(body: unknown): PageIntrospection | null {
  if (!body || typeof body !== 'object') return null
  const o = body as Record<string, unknown>
  if (typeof o.url !== 'string') return null
  const intro: PageIntrospection = {
    url: o.url,
    title: typeof o.title === 'string' ? o.title : undefined,
  }
  if (Array.isArray(o.forms)) {
    intro.forms = o.forms.map((f: any) => ({
      fields: Array.isArray(f?.fields) ? f.fields.map((fd: any) => ({
        name: String(fd?.name ?? ''),
        type: String(fd?.type ?? 'text'),
        selector: String(fd?.selector ?? ''),
        label: fd?.label != null ? String(fd.label) : undefined,
        placeholder: fd?.placeholder != null ? String(fd.placeholder) : undefined,
      })) : [],
      submitButton: f?.submitButton && typeof f.submitButton === 'object'
        ? { text: String(f.submitButton.text ?? ''), selector: String(f.submitButton.selector ?? '') }
        : undefined,
    }))
  }
  if (Array.isArray(o.ctas)) {
    intro.ctas = o.ctas.map((c: any) => ({
      text: String(c?.text ?? ''),
      selector: String(c?.selector ?? ''),
      role: c?.role != null ? String(c.role) : undefined,
      href: c?.href != null ? String(c.href) : undefined,
    }))
  }
  if (o.loginIndicators && typeof o.loginIndicators === 'object') {
    const li = o.loginIndicators as Record<string, unknown>
    intro.loginIndicators = {
      hasEmailField: Boolean(li.hasEmailField),
      hasPasswordField: Boolean(li.hasPasswordField),
      emailSelector: li.emailSelector != null ? String(li.emailSelector) : undefined,
      passwordSelector: li.passwordSelector != null ? String(li.passwordSelector) : undefined,
      submitText: li.submitText != null ? String(li.submitText) : undefined,
      submitSelector: li.submitSelector != null ? String(li.submitSelector) : undefined,
    }
  }
  return intro
}

/**
 * GET /api/browser/introspect
 * Returns latest page introspection for the user's paired browser session.
 * 200 + JSON body or 404 when no paired session / no introspection (body: { paired: false, needsYou: 'pair_browser' }).
 */
export async function GET(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  try {
    const supabase = await createClient()
    const identity = await getDefaultIdentity(userId)
    if (!identity) {
      return NextResponse.json({ paired: false, needsYou: 'pair_browser', introspection: null }, { status: 200 })
    }

    const { data: session, error } = await supabase
      .from('browser_sessions')
      .select('id, metadata')
      .eq('identity_id', identity.id)
      .eq('status', 'paired')
      .order('last_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error || !session) {
      return NextResponse.json({ paired: false, needsYou: 'pair_browser', introspection: null }, { status: 200 })
    }

    const introspection = (session.metadata as Record<string, unknown>)?.introspection ?? null
    return NextResponse.json({
      paired: true,
      sessionId: session.id,
      introspection,
      needsYou: introspection ? null : 'pair_browser',
    })
  } catch (e) {
    console.error('[BrowserIntrospect] GET error:', e)
    return NextResponse.json({ paired: false, needsYou: 'pair_browser', introspection: null }, { status: 200 })
  }
}

/**
 * POST /api/browser/introspect
 * Store page introspection for the user's paired session (e.g. from extension or Playwright).
 * Body: { introspection: PageIntrospection } or inline PageIntrospection.
 */
export async function POST(request: NextRequest) {
  const auth = await requireAuth(request)
  if (auth instanceof NextResponse) return auth
  const { userId } = auth

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const introspection = (body && typeof body === 'object' && (body as any).introspection != null)
    ? parseIntrospectionBody((body as any).introspection)
    : parseIntrospectionBody(body)
  if (!introspection) {
    return NextResponse.json({ error: 'introspection with url is required' }, { status: 400 })
  }

  try {
    const supabase = await createClient()
    const identity = await getDefaultIdentity(userId)
    if (!identity) {
      return NextResponse.json({ error: 'No identity' }, { status: 404 })
    }

    const { data: session } = await supabase
      .from('browser_sessions')
      .select('id, metadata')
      .eq('identity_id', identity.id)
      .eq('status', 'paired')
      .order('last_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!session) {
      return NextResponse.json({ paired: false, error: 'No paired browser session' }, { status: 404 })
    }

    const metadata = (session.metadata as Record<string, unknown>) || {}
    const updated = {
      ...metadata,
      introspection,
      introspectionAt: new Date().toISOString(),
    }

    await supabase
      .from('browser_sessions')
      .update({
        metadata: updated,
        last_seen_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', session.id)

    return NextResponse.json({ success: true, sessionId: session.id })
  } catch (e) {
    console.error('[BrowserIntrospect] POST error:', e)
    return NextResponse.json({ error: 'Failed to store introspection' }, { status: 500 })
  }
}
