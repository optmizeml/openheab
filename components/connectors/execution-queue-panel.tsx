/**
 * Execution Plan Queue — Pending connector/sidecar/runtime plans and manual-login deep links.
 */

'use client'

import { useEffect, useState } from 'react'

interface ExecutionStatus {
  devices: Array<{ deviceId: string; lastSeenAt: string }>
  pendingPlans: Array<{
    id: string
    deviceId: string
    subjectType: string
    subjectFingerprint: string
    status: string
    idempotencyKey: string | null
    isRuntime: boolean
    lastErrorCode: string | null
    updatedAt: string
  }>
  divergences: Array<{
    id: string
    subjectType: string
    subjectFingerprint: string
    status: string
    repairPlane: string | null
    updatedAt: string
  }>
  connectorQueue: Array<{
    id: string
    connectionId: string
    actionKey: string
    status: string
    lastErrorCode: string | null
    updatedAt: string
  }>
}

export default function ExecutionQueuePanel({ organizationId }: { organizationId: string }) {
  const [status, setStatus] = useState<ExecutionStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => {
    fetch(`/api/sidecar/status?org=${organizationId}`)
      .then((res) => res.json())
      .then((data) => {
        setStatus(data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [organizationId])

  const copyDeepLink = (planId: string, deviceId: string) => {
    const deep = `executionos://resume?org=${organizationId}&device=${encodeURIComponent(deviceId)}&plan=${planId}`
    const fallback = `${typeof window !== 'undefined' ? window.location.origin : ''}/org/${organizationId}/integrations/connectors?highlight=${planId}`
    const text = navigator.clipboard ? deep : fallback
    if (navigator.clipboard) {
      navigator.clipboard.writeText(deep).then(() => {
        setCopiedId(planId)
        setTimeout(() => setCopiedId(null), 2000)
      })
    }
  }

  if (loading) return <div className="text-sm text-gray-500 p-4">Loading…</div>
  if (!status) return null

  const sidecarPlans = status.pendingPlans.filter((p) => !p.isRuntime)
  const runtimePlans = status.pendingPlans.filter((p) => p.isRuntime)
  const needsReauth = status.connectorQueue.some((q) => q.status === 'failed' && q.lastErrorCode?.toLowerCase().includes('reauth'))

  return (
    <div className="border rounded-lg p-4 mb-8 bg-white">
      <h3 className="font-semibold text-lg mb-4">Pending</h3>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <div>
          <div className="text-sm text-gray-600">Pending connector</div>
          <div className="text-xl font-bold">{status.connectorQueue.length}</div>
          {status.connectorQueue.some((q) => q.lastErrorCode) && (
            <div className="text-xs text-amber-600 mt-1">Last error on queue</div>
          )}
        </div>
        <div>
          <div className="text-sm text-gray-600">Pending sidecar</div>
          <div className="text-xl font-bold">{sidecarPlans.length}</div>
        </div>
        <div>
          <div className="text-sm text-gray-600">Pending runtime</div>
          <div className="text-xl font-bold">{runtimePlans.length}</div>
        </div>
        <div>
          <div className="text-sm text-gray-600">Needs attention</div>
          <div className="text-xl font-bold">{status.divergences.length}</div>
        </div>
      </div>

      {needsReauth && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded text-sm text-amber-800">
          One or more connectors need re-auth. Reconnect in the cards below.
        </div>
      )}

      {(status.divergences.length > 0 || status.pendingPlans.length > 0) && (
        <div className="space-y-4">
          {status.divergences.length > 0 && (
            <div>
              <div className="text-sm font-semibold text-gray-700 mb-2">Manual login required</div>
              <ul className="space-y-2">
                {status.divergences.slice(0, 10).map((d) => (
                  <li key={d.id} className="flex items-center justify-between text-sm bg-gray-50 rounded px-3 py-2">
                    <span className="text-gray-700">
                      {d.subjectType} / {String(d.subjectFingerprint).slice(0, 12)}…
                      {d.repairPlane && <span className="text-gray-500 ml-2">(Updating)</span>}
                    </span>
                    <a
                      href={`/org/${organizationId}/integrations/connectors?highlight=${d.id}`}
                      className="text-blue-600 hover:underline"
                    >
                      Open connectors
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {status.pendingPlans.length > 0 && (
            <div>
              <div className="text-sm font-semibold text-gray-700 mb-2">Pending plans (Resume)</div>
              <ul className="space-y-2">
                {status.pendingPlans.slice(0, 10).map((p) => (
                  <li key={p.id} className="flex items-center justify-between text-sm bg-gray-50 rounded px-3 py-2">
                    <span className="text-gray-700">
                      {p.subjectType} / {String(p.subjectFingerprint).slice(0, 12)}… — {p.isRuntime ? 'runtime' : 'sidecar'}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyDeepLink(p.id, p.deviceId)}
                      className="text-blue-600 hover:underline"
                    >
                      {copiedId === p.id ? 'Copied' : 'Copy deep-link to resume'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {status.connectorQueue.length > 0 && (
            <div>
              <div className="text-sm font-semibold text-gray-700 mb-2">Connector queue (last errors)</div>
              <ul className="space-y-1 text-sm text-gray-600">
                {status.connectorQueue.filter((q) => q.lastErrorCode).slice(0, 5).map((q) => (
                  <li key={q.id}>
                    {q.actionKey}: {String(q.lastErrorCode).slice(0, 60)}
                    {q.lastErrorCode && q.lastErrorCode.length > 60 ? '…' : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {status.connectorQueue.length === 0 && status.pendingPlans.length === 0 && status.divergences.length === 0 && (
        <p className="text-sm text-gray-500">No pending tasks.</p>
      )}
    </div>
  )
}
