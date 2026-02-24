/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Management Page
 * 
 * Organization-scoped connector management UI.
 */

import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/execution-connectors/auth-helpers'
import ConnectorsDashboard from '@/components/connectors/connectors-dashboard'

export const dynamic = 'force-dynamic'

interface PageProps {
  params: Promise<{ id: string }>
  searchParams: Promise<{ connected?: string; error?: string; connectionId?: string }>
}

export default async function ConnectorsPage({ params, searchParams }: PageProps) {
  const { userId } = await requireAuth()
  const { id: organizationId } = await params
  const { connected, error, connectionId } = await searchParams

  const supabase = await createClient()

  // Verify organization membership
  const { data: member } = await supabase
    .from('organization_members')
    .select('organization_id, role')
    .eq('organization_id', organizationId)
    .eq('user_id', userId)
    .single()

  if (!member) {
    notFound()
  }

  const { data: connections } = await supabase
    .from('org_connections')
    .select('id, system_name, auth_type, status, scopes_json, metadata, created_at, updated_at, last_used_at, last_test_at, last_error_code')
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: false })

  const connectionIds = (connections || []).map((c: { id: string }) => c.id)
  const { data: events } = connectionIds.length > 0
    ? await supabase
        .from('connector_events')
        .select('id, connection_id, event_type, detail_json, created_at')
        .in('connection_id', connectionIds)
        .order('created_at', { ascending: false })
        .limit(50)
    : { data: [] }

  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const { data: queueRows } = connectionIds.length > 0
    ? await supabase
        .from('connector_execution_queue')
        .select('connection_id, status, last_error_code')
        .in('connection_id', connectionIds)
        .in('status', ['queued', 'running', 'failed'])
        .gte('created_at', since7d)
    : { data: [] }

  const pendingByConn: Record<string, { count: number; lastErrorCode: string | null }> = {}
  for (const q of queueRows || []) {
    const r = q as { connection_id: string; status: string; last_error_code: string | null }
    if (!pendingByConn[r.connection_id]) pendingByConn[r.connection_id] = { count: 0, lastErrorCode: null }
    pendingByConn[r.connection_id].count += 1
    if (r.last_error_code) pendingByConn[r.connection_id].lastErrorCode = r.last_error_code
  }

  return (
    <ConnectorsDashboard
      organizationId={organizationId}
      connections={connections || []}
      events={events || []}
      pendingByConnection={pendingByConn}
      connected={connected || undefined}
      error={error || undefined}
      connectionId={connectionId || undefined}
    />
  )
}
