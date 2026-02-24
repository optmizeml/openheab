/**
 * ORG ADMIN — User sync (SCIM-lite, INTERNAL_UI, admin only)
 * Body: [{ email_hash, role }]
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: organizationId } = await params
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    }

    // Check admin role
    const { data: member } = await supabase
      .from('organization_members')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .maybeSingle()

    if (!member || member.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const users = (body.users || []) as Array<{ email_hash: string; role: 'admin' | 'operator' | 'viewer' }>

    if (!Array.isArray(users) || users.length === 0) {
      return NextResponse.json({ error: 'users array required' }, { status: 400 })
    }

    const serviceSupabase = createServiceClient()
    const now = new Date().toISOString()

    // Upsert sync records (best-effort per row)
    for (const user of users) {
      if (!user.email_hash || !user.role) continue
      try {
        await serviceSupabase
          .from('org_user_sync')
          .upsert(
            {
              organization_id: organizationId,
              email_hash: user.email_hash,
              role: user.role,
              synced_at: now,
            },
            { onConflict: 'organization_id,email_hash' }
          )
      } catch {
        // Best-effort
      }
    }

    return NextResponse.json({
      ok: true,
      synced: users.length,
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
