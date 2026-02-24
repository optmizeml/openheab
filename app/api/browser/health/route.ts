/**
 * GET /api/browser/health
 * Returns paired status, lastIntrospectionAt, lastProofAt for the logged-in user.
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getDefaultIdentity } from '@/lib/executeos/identity/vault'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

const unpairedResponse = () =>
  NextResponse.json({
    paired: false,
    lastIntrospectionAt: null,
    lastProofAt: null,
  })

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let identity
    try {
      identity = await getDefaultIdentity(user.id)
    } catch {
      return unpairedResponse()
    }
    if (!identity) {
      return unpairedResponse()
    }

    const { data: session } = await supabase
      .from('browser_sessions')
      .select('id, last_seen_at')
      .eq('identity_id', identity.id)
      .eq('status', 'paired')
      .order('last_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const { data: lastIntro } = await supabase
      .from('browser_introspection_requests')
      .select('fulfilled_at')
      .eq('user_id', user.id)
      .eq('status', 'fulfilled')
      .not('fulfilled_at', 'is', null)
      .order('fulfilled_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    const { data: lastProofTask } = await supabase
      .from('browser_tasks')
      .select('completed_at')
      .eq('identity_id', identity.id)
      .not('proof_json', 'is', null)
      .not('completed_at', 'is', null)
      .order('completed_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    return NextResponse.json({
      paired: !!session,
      lastIntrospectionAt: lastIntro?.fulfilled_at ?? null,
      lastProofAt: lastProofTask?.completed_at ?? null,
    })
  } catch (err: any) {
    console.error('[BrowserHealth]', err)
    // Never 500: return safe unpaired payload so health checks and UI stay stable
    return unpairedResponse()
  }
}
