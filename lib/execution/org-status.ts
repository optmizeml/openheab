/**
 * Execution status for org (shared by API and dashboard).
 * No secrets; INTERNAL_UI only.
 */

import { getProtocolMetric } from '@/lib/invariants/metrics'

export async function getExecutionStatus(
  supabase: Awaited<ReturnType<typeof import('@/lib/supabase/server').createClient>>,
  organizationId: string
): Promise<{
  organizationId: string
  planes: {
    connectors: {
      pending: number
      succeeded_7d: number
      failed_7d: number
      blocked_7d: number
      connections: Array<{
        connectionId: string
        provider: string
        status: string
        lastErrorCode?: string
        lastBlockReason?: string
        pendingFinishCount: number
        failed7d: number
        blocked7d: number
      }>
    }
    sidecar: {
      devicesLastSeen: Array<{ deviceId: string; lastSeen: string }>
      pendingPlans: number
      manualLoginRequiredCount: number
      succeeded_7d: number
      failed_7d: number
    }
    runtime_node: {
      pending: number
      failed: number
      succeeded_7d: number
      failed_7d: number
    }
  }
  manualLoginQueue: Array<{
    deviceId: string
    subjectType: string
    subjectFingerprint: string
    resumeHint?: { url?: string; instruction?: string; lastStep?: string }
  }>
}> {
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  const [
    { data: connections },
    { data: sidecarDevices },
    { data: allPlanRequests },
  ] = await Promise.all([
    supabase
      .from('org_connections')
      .select('id, system_name, status, last_error_code, last_block_reason')
      .eq('organization_id', organizationId),
    supabase
      .from('sidecar_device_registrations')
      .select('device_id, last_seen_at')
      .eq('organization_id', organizationId),
    supabase
      .from('sidecar_plan_requests')
      .select('id, device_id, subject_type, subject_fingerprint, status, resume_hint_json, idempotency_key')
      .eq('organization_id', organizationId)
      .gte('created_at', since7d),
  ])

  const connectionIds = (connections || []).map((c: any) => c.id)
  let queueRowsData: any[] = []
  if (connectionIds.length > 0) {
    const { data: q } = await supabase
      .from('connector_execution_queue')
      .select('connection_id, status')
      .in('connection_id', connectionIds)
      .gte('created_at', since7d)
    queueRowsData = q || []
  }

  const pendingByConn: Record<string, number> = {}
  const failedByConn: Record<string, number> = {}
  const blockedByConn: Record<string, number> = {}
  for (const r of queueRowsData) {
    const cid = r.connection_id
    if (r.status === 'queued' || r.status === 'running') pendingByConn[cid] = (pendingByConn[cid] || 0) + 1
    if (r.status === 'failed') failedByConn[cid] = (failedByConn[cid] || 0) + 1
    if (r.status === 'blocked_needs_reauth' || r.status === 'blocked_guardian') blockedByConn[cid] = (blockedByConn[cid] || 0) + 1
  }

  const connectorConnections = (connections || []).map((c: any) => ({
    connectionId: c.id,
    provider: c.system_name,
    status: c.status,
    lastErrorCode: c.last_error_code ?? undefined,
    lastBlockReason: c.last_block_reason ?? undefined,
    pendingFinishCount: pendingByConn[c.id] || 0,
    failed7d: failedByConn[c.id] || 0,
    blocked7d: blockedByConn[c.id] || 0,
  }))

  const sidecarPlans = (allPlanRequests || []).filter((p: any) => !String(p.idempotency_key || '').startsWith('desktop|'))
  const runtimePlans = (allPlanRequests || []).filter((p: any) => String(p.idempotency_key || '').startsWith('desktop|'))
  const sidecarPending = sidecarPlans.filter((p: any) => p.status === 'pending').length
  const sidecarManualLogin = sidecarPlans.filter((p: any) => p.status === 'manual_login_required').length
  const runtimePending = runtimePlans.filter((p: any) => p.status === 'pending' || p.status === 'running').length
  const runtimeFailed = runtimePlans.filter((p: any) => p.status === 'failed').length

  const [connectorOk7d, connectorFail7d, sidecarOk7d, sidecarFail7d, runtimeOk7d, runtimeFail7d] = await Promise.all([
    getProtocolMetric({ metricName: 'execution_connector_ok_7d', organizationId }),
    getProtocolMetric({ metricName: 'execution_connector_fail_7d', organizationId }),
    getProtocolMetric({ metricName: 'execution_sidecar_ok_7d', organizationId }),
    getProtocolMetric({ metricName: 'execution_sidecar_fail_7d', organizationId }),
    getProtocolMetric({ metricName: 'execution_runtime_ok_7d', organizationId }),
    getProtocolMetric({ metricName: 'execution_runtime_fail_7d', organizationId }),
  ])

  const manualLoginQueue = sidecarPlans
    .filter((p: any) => p.status === 'manual_login_required')
    .map((p: any) => ({
      deviceId: p.device_id,
      subjectType: p.subject_type,
      subjectFingerprint: p.subject_fingerprint,
      resumeHint: p.resume_hint_json ?? undefined,
    }))

  return {
    organizationId,
    planes: {
      connectors: {
        pending: Object.values(pendingByConn).reduce((a, b) => a + b, 0),
        succeeded_7d: connectorOk7d,
        failed_7d: connectorFail7d,
        blocked_7d: Object.values(blockedByConn).reduce((a, b) => a + b, 0),
        connections: connectorConnections,
      },
      sidecar: {
        devicesLastSeen: (sidecarDevices || []).map((d: any) => ({ deviceId: d.device_id, lastSeen: d.last_seen_at })),
        pendingPlans: sidecarPending,
        manualLoginRequiredCount: sidecarManualLogin,
        succeeded_7d: sidecarOk7d,
        failed_7d: sidecarFail7d,
      },
      runtime_node: {
        pending: runtimePending,
        failed: runtimeFailed,
        succeeded_7d: runtimeOk7d,
        failed_7d: runtimeFail7d,
      },
    },
    manualLoginQueue,
  }
}
