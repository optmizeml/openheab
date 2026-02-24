/**
 * Sidecar + Runtime Node Status Component
 */

'use client'

import { useEffect, useState } from 'react'

interface SidecarStatus {
  devices: Array<{ deviceId: string; lastSeenAt: string; createdAt: string }>
  pendingPlans: Array<{
    id: string
    deviceId: string
    subjectType: string
    subjectFingerprint: string
    status: string
    lastErrorCode: string | null
    updatedAt: string
  }>
  divergences: Array<{
    id: string
    subjectType: string
    subjectFingerprint: string
    status: string
    repairPlane: string | null
    lastErrorCode: string | null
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

export default function SidecarRuntimeStatus({ organizationId }: { organizationId: string }) {
  const [status, setStatus] = useState<SidecarStatus | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/sidecar/status?org=${organizationId}`)
      .then((res) => res.json())
      .then((data) => {
        setStatus(data)
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [organizationId])

  if (loading) return <div className="text-sm text-gray-500">Loading...</div>
  if (!status) return null

  const totalPending = status.pendingPlans.length + status.divergences.length + status.connectorQueue.length
  const lastError =
    status.pendingPlans.find((p) => p.lastErrorCode)?.lastErrorCode ||
    status.divergences.find((d) => d.lastErrorCode)?.lastErrorCode ||
    status.connectorQueue.find((q) => q.lastErrorCode)?.lastErrorCode ||
    null

  return (
    <div className="border rounded-lg p-4 space-y-4">
      <h3 className="font-semibold text-lg">Runtime Mesh Status</h3>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <div className="text-sm text-gray-600">Sidecar Devices</div>
          <div className="text-2xl font-bold">{status.devices.length}</div>
          {status.devices.length > 0 && (
            <div className="text-xs text-gray-500 mt-1">
              Last seen: {new Date(status.devices[0].lastSeenAt).toLocaleString()}
            </div>
          )}
        </div>

        <div>
          <div className="text-sm text-gray-600">Pending Repairs</div>
          <div className="text-2xl font-bold">{totalPending}</div>
          {lastError && <div className="text-xs text-red-500 mt-1">Error: {lastError}</div>}
        </div>
      </div>

      {status.divergences.length > 0 && (
        <div>
          <div className="text-sm font-semibold mb-2">Manual Login Required</div>
          <div className="space-y-1">
            {status.divergences.slice(0, 3).map((d) => (
              <div key={d.id} className="text-xs text-gray-600">
                {d.subjectType} / {d.subjectFingerprint.slice(0, 8)}...
                {d.repairPlane && <span className="ml-2 text-gray-400">({d.repairPlane})</span>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
