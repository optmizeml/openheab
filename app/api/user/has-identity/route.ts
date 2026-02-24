/**
 * GET /api/user/has-identity
 * Returns whether the user has at least one identity (for identity onboarding gate).
 */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data, error } = await supabase
      .from('identities')
      .select('id')
      .eq('user_id', user.id)
      .limit(1)

    if (error) {
      return NextResponse.json({ hasIdentity: false, error: error.message }, { status: 200 })
    }
    return NextResponse.json({ hasIdentity: Array.isArray(data) && data.length > 0 })
  } catch (e: any) {
    return NextResponse.json({ hasIdentity: false, error: e?.message }, { status: 200 })
  }
}
