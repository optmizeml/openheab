/**
 * V6 — Audit Export (Enterprise Feature)
 * CSV export: timestamp, action_family, plane, decision, status
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { checkOrgRole } from '@/lib/rbac/v6-role-check'
import { isSoloMode } from '@/lib/org/v7-profile-type'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const { id: organizationId } = await params
    
    // V7: Hide for solo mode
    const soloMode = await isSoloMode(supabase, organizationId)
    if (soloMode) {
      return NextResponse.json({ error: 'Not available' }, { status: 404 })
    }
    
    // Check RBAC: admin or owner only
    const roleCheck = await checkOrgRole(supabase, user.id, organizationId, ['admin', 'owner'])
    if (!roleCheck.allowed) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }
    
    const service = createServiceClient()
    
    // Get audit data (no PII)
    const { data: events } = await service
      .from('execution_events')
      .select('created_at, action_family, plane, decision, status')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(10000)
    
    if (!events || events.length === 0) {
      return NextResponse.json({ error: 'No data' }, { status: 404 })
    }
    
    // Generate CSV
    const headers = ['timestamp', 'action_family', 'plane', 'decision', 'status']
    const rows = events.map((e: any) => [
      e.created_at || '',
      e.action_family || '',
      e.plane || '',
      e.decision || '',
      e.status || '',
    ])
    
    const csv = [
      headers.join(','),
      ...rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n')
    
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="audit-export-${organizationId}-${Date.now()}.csv"`,
      },
    })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to export' }, { status: 500 })
  }
}
