/**
 * ORG EXPORT — Audit log export (INTERNAL_UI, admin only)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'

export const ROUTE_CLASS = 'INTERNAL_UI' as const
export const dynamic = 'force-dynamic'

function redactSecrets(text: string): string {
  // Redact UUIDs that might be tokens
  return text
    .replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi, (match) => {
      // Keep first 8 chars for reference
      return match.slice(0, 8) + '…'
    })
    .replace(/[A-Za-z0-9_-]{32,}/g, (match) => {
      // Likely token
      if (match.length > 40) return '[TOKEN]'
      return match
    })
}

export async function GET(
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

    const since = request.nextUrl.searchParams.get('since') || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const format = request.nextUrl.searchParams.get('format') || 'json'

    const serviceSupabase = createServiceClient()

    // Fetch audit data
    const { data: feedEvents } = await serviceSupabase
      .from('execution_feed_events')
      .select('id, human_summary, status, created_at, source_type, execution_event_id')
      .eq('organization_id', organizationId)
      .gte('created_at', since)
      .order('created_at', { ascending: false })

    const { data: runs } = await serviceSupabase
      .from('execution_runs')
      .select('id, status, created_at, completed_at, plane')
      .eq('organization_id', organizationId)
      .gte('created_at', since)
      .order('created_at', { ascending: false })

    // Redact secrets
    const auditData = {
      organization_id: organizationId.slice(0, 8) + '…',
      since,
      feed_events: (feedEvents || []).map((e: any) => ({
        id: e.id.slice(0, 8) + '…',
        summary: redactSecrets(e.human_summary || ''),
        status: e.status,
        created_at: e.created_at,
        source_type: e.source_type,
        execution_event_id: e.execution_event_id ? e.execution_event_id.slice(0, 8) + '…' : null,
      })),
      runs: (runs || []).map((r: any) => ({
        id: r.id.slice(0, 8) + '…',
        status: r.status,
        created_at: r.created_at,
        completed_at: r.completed_at,
        plane: r.plane,
      })),
    }

    if (format === 'csv') {
      // Simple CSV export
      const csvLines = [
        'Type,ID,Summary,Status,Created At',
        ...(auditData.feed_events.map((e: any) => `feed_event,${e.id},"${e.summary}",${e.status},${e.created_at}`)),
        ...(auditData.runs.map((r: any) => `run,${r.id},"",${r.status},${r.created_at}`)),
      ]
      return new NextResponse(csvLines.join('\n'), {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="audit-${organizationId.slice(0, 8)}.csv"`,
        },
      })
    }

    return NextResponse.json(auditData, {
      headers: {
        'Content-Disposition': `attachment; filename="audit-${organizationId.slice(0, 8)}.json"`,
      },
    })
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Internal error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
