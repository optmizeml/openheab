/**
 * SIDECAR — SSE stream of OperationalState (internal, device token auth)
 */

import { NextRequest } from 'next/server'
import { verifyDeviceToken } from '@/lib/sidecar/device-token'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export const dynamic = 'force-dynamic'

function getBearerToken(request: NextRequest): string | null {
  const auth = request.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  return auth.slice(7).trim()
}

export async function GET(request: NextRequest) {
  // Protocol version handshake
  const extVersion = request.headers.get('X-ExecutionOS-Ext-Version')
  const extProto = request.headers.get('X-ExecutionOS-Ext-Proto')
  // Min version enforced: must match or exceed server requirement
  const MIN_EXT_VERSION = process.env.MIN_EXT_VERSION || '1.0.0'
  
  if (extVersion && extProto === '1') {
    const [major, minor, patch] = extVersion.split('.').map(Number)
    const [minMajor, minMinor, minPatch] = MIN_EXT_VERSION.split('.').map(Number)
    
    if (major < minMajor || (major === minMajor && minor < minMinor) || 
        (major === minMajor && minor === minMinor && patch < minPatch)) {
      return new Response('Extension update required', {
        status: 426,
        headers: { 'X-ExecutionOS-Min-Ext-Version': MIN_EXT_VERSION },
      })
    }
  }
  
  const token = getBearerToken(request)
  if (!token) {
    return new Response('Unauthorized', { status: 401 })
  }
  let payload = verifyDeviceToken(token)
  if (!payload) {
    return new Response('Invalid or expired token', { status: 401 })
  }
  const supabase = await createClient()
  const { data: device } = await supabase
    .from('sidecar_device_registrations')
    .select('last_token_issued_at, revoked_at')
    .eq('organization_id', payload.orgId)
    .eq('device_id', payload.deviceId)
    .maybeSingle()
  const dev = device as { last_token_issued_at?: string; revoked_at?: string } | null
  if (dev?.revoked_at) {
    return new Response('Device was revoked', { status: 401 })
  }
  const lastIssued = dev?.last_token_issued_at
  if (lastIssued) {
    payload = verifyDeviceToken(token, { lastTokenIssuedAt: lastIssued })
    if (!payload) {
      return new Response('Device access was refreshed; use refresh endpoint', { status: 401 })
    }
  }

  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
      }
      try {
        const [
          { data: rows },
          { count: pendingCount },
          { data: manualRows },
          { data: orgConns },
          { data: queueRows },
        ] = await Promise.all([
          supabase
            .from('sidecar_observed_states')
            .select('subject_type, subject_fingerprint, observed_state_json')
            .eq('organization_id', payload.orgId)
            .limit(50),
          supabase
            .from('sidecar_plan_requests')
            .select('id', { count: 'exact', head: true })
            .eq('organization_id', payload.orgId)
            .eq('device_id', payload.deviceId)
            .eq('status', 'pending'),
          supabase
            .from('sidecar_observed_states')
            .select('observed_state_json')
            .eq('organization_id', payload.orgId)
            .eq('device_id', payload.deviceId),
          supabase
            .from('org_connections')
            .select('id, system_name, last_block_reason')
            .eq('organization_id', payload.orgId),
          supabase
            .from('connector_execution_queue')
            .select('connection_id, status')
            .in('status', ['queued', 'running'])
            .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()),
        ])
        const states = (rows || []).map((r: any) => ({
          subject: { type: r.subject_type, fingerprint: r.subject_fingerprint },
          state: r.observed_state_json?.state ?? 'unknown',
          finality: r.observed_state_json?.finality ?? 'soft',
          assumed: r.observed_state_json?.assumed ?? false,
          reliance: r.observed_state_json?.reliance ?? 'advisory',
          authority_stage: r.observed_state_json?.authority_stage ?? 'advisory',
          canonical: r.observed_state_json?.canonical ?? false,
          effective_at: new Date().toISOString(),
          proof: r.observed_state_json?.proof ?? {},
        }))
        const manualLoginCount = (manualRows || []).filter(
          (r: any) => r.observed_state_json?.manualLoginRequired === true
        ).length
        const connectionIds = (orgConns || []).map((c: any) => c.id)
        const pendingByConn: Record<string, number> = {}
        for (const q of queueRows || []) {
          const cid = (q as any).connection_id
          if (connectionIds.includes(cid)) pendingByConn[cid] = (pendingByConn[cid] || 0) + 1
        }
        const pendingFinishes = (orgConns || []).map((c: any) => ({
          provider: c.system_name,
          pendingCount: pendingByConn[c.id] || 0,
          lastBlockReason: c.last_block_reason ?? undefined,
        })).filter((p: any) => p.pendingCount > 0 || p.lastBlockReason)
        const pendingConnectorTotal = Object.values(pendingByConn).reduce((a, b) => a + b, 0)
        send({
          states,
          pendingPlanCount: pendingCount ?? 0,
          manualLoginRequiredCount: manualLoginCount,
          pendingConnectorFinishCount: pendingConnectorTotal,
          pendingFinishes,
        })
      } catch (_) {
        send({
          states: [],
          pendingPlanCount: 0,
          manualLoginRequiredCount: 0,
          pendingConnectorFinishCount: 0,
          pendingFinishes: [],
        })
      }
      controller.close()
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
    },
  })
}
