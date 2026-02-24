'use client'

/**
 * Execution settings client component — autopilot + scopes UI.
 */

import { useState, useTransition, useEffect } from 'react'

const SAFE_ACTION_KEYS = [
  'comment',
  'note',
  'message',
  'attach_reference',
  'repair_drift',
  'add_reaction',
  'reply_in_thread',
  'assign_issue',
  'set_priority',
  'set_tags',
  'set_assignee',
  'addLabelToMessage',
  'addMetadata',
] as const

const DESTRUCTIVE_ACTION_KEYS = [
  'close_ticket',
  'set_case_status',
  'suspend_user',
  'add_user_to_group',
  'mark_uncollectible',
] as const

interface ExecutionSettingsClientProps {
  organizationId: string
  initialData: {
    guardianMode: string
    autopilot: {
      enabled: boolean
      max_actions_per_hour: number
      quiet_hours: { enabled?: boolean; start?: string; end?: string } | null
      last_run_at: string | null
      last_actions_count: number | null
      last_error_code: string | null
    }
    connectors: Array<{
      connectionId: string
      provider: string
      status: string
      actionableStatus: string
      lastTestAt: string | null
      pendingFinishCount: number
      scopes: { safe: string[]; destructive: string[] }
    }>
    devices: Array<{
      deviceId: string
      label: string
      lastSeenAt: string | null
      revokedAt: string | null
      scopes: { allowedPlanes: string[] }
    }>
    reference?: {
      attach_references: boolean
      allow_compact: boolean
      allow_full: boolean
      allow_pre_final: boolean
    }
  }
  guardianMode: string
}

export function ExecutionSettingsClient({ organizationId, initialData, guardianMode }: ExecutionSettingsClientProps) {
  const [autopilotEnabled, setAutopilotEnabled] = useState(initialData.autopilot.enabled)
  const [maxActionsPerHour, setMaxActionsPerHour] = useState(initialData.autopilot.max_actions_per_hour)
  const [quietHoursEnabled, setQuietHoursEnabled] = useState(initialData.autopilot.quiet_hours?.enabled ?? false)
  const [quietStart, setQuietStart] = useState(initialData.autopilot.quiet_hours?.start ?? '22:00')
  const [quietEnd, setQuietEnd] = useState(initialData.autopilot.quiet_hours?.end ?? '08:00')
  const [connectorScopes, setConnectorScopes] = useState(
    new Map(initialData.connectors.map((c) => [c.connectionId, { safe: [...c.scopes.safe], destructive: [...c.scopes.destructive] }]))
  )
  const [deviceScopes, setDeviceScopes] = useState(
    new Map(initialData.devices.map((d) => [d.deviceId, { allowedPlanes: [...d.scopes.allowedPlanes] }]))
  )
  const [referenceAttach, setReferenceAttach] = useState(initialData.reference?.attach_references ?? true)
  const [referenceCompact, setReferenceCompact] = useState(initialData.reference?.allow_compact ?? true)
  const [referenceFull, setReferenceFull] = useState(initialData.reference?.allow_full ?? false)
  const [referencePreFinal, setReferencePreFinal] = useState(initialData.reference?.allow_pre_final ?? false)
  const [isPending, startTransition] = useTransition()
  const [saveMessage, setSaveMessage] = useState<string | null>(null)

  const handleAutopilotSave = async () => {
    startTransition(async () => {
      try {
        const res = await fetch(`/api/org/${organizationId}/execution/settings/autopilot`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            enabled: autopilotEnabled,
            max_actions_per_hour: maxActionsPerHour,
            quiet_hours: quietHoursEnabled ? { enabled: true, start: quietStart, end: quietEnd } : null,
          }),
        })
        if (res.ok) {
          setSaveMessage('Autopilot settings saved')
          setTimeout(() => setSaveMessage(null), 3000)
        } else {
          setSaveMessage('Failed to save')
        }
      } catch {
        setSaveMessage('Failed to save')
      }
    })
  }

  const handleScopesSave = async (target: 'connection' | 'device', id: string, scopesPatch: { allowed_action_keys?: string[]; allowed_planes?: string[] }) => {
    startTransition(async () => {
      try {
        const res = await fetch(`/api/org/${organizationId}/execution/settings/scopes`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ target, id, scopesPatch }),
        })
        if (res.ok) {
          setSaveMessage(`Scopes updated for ${target}`)
          setTimeout(() => setSaveMessage(null), 3000)
        } else {
          setSaveMessage('Failed to save')
        }
      } catch {
        setSaveMessage('Failed to save')
      }
    })
  }

  const handleEnableSafeEverywhere = () => {
    for (const conn of initialData.connectors) {
      const current = connectorScopes.get(conn.connectionId) ?? { safe: [], destructive: [] }
      const updated = {
        allowed_action_keys: [...new Set([...current.safe, ...SAFE_ACTION_KEYS])],
      }
      handleScopesSave('connection', conn.connectionId, updated)
      setConnectorScopes((prev) => {
        const next = new Map(prev)
        next.set(conn.connectionId, { safe: [...SAFE_ACTION_KEYS], destructive: current.destructive })
        return next
      })
    }
  }

  const handleDisableDestructiveEverywhere = () => {
    for (const conn of initialData.connectors) {
      const current = connectorScopes.get(conn.connectionId) ?? { safe: [], destructive: [] }
      const updated = {
        allowed_action_keys: current.safe.filter((k) => !DESTRUCTIVE_ACTION_KEYS.includes(k as any)),
      }
      handleScopesSave('connection', conn.connectionId, updated)
      setConnectorScopes((prev) => {
        const next = new Map(prev)
        next.set(conn.connectionId, { safe: current.safe, destructive: [] })
        return next
      })
    }
  }

  const blocked = guardianMode === 'halted' || guardianMode === 'unsafe'

  return (
    <div className="space-y-8">
      {saveMessage && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-800">
          {saveMessage}
        </div>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-medium text-slate-800 mb-4">Autopilot</h2>
        <div className="space-y-4">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={autopilotEnabled}
              onChange={(e) => setAutopilotEnabled(e.target.checked)}
              disabled={blocked}
              className="w-4 h-4"
            />
            <span className="text-sm text-slate-700">Enabled</span>
          </label>
          {blocked && (
            <p className="text-xs text-slate-500 ml-7">Cannot enable when guardian is {guardianMode}</p>
          )}

          <div>
            <label className="block text-sm text-slate-700 mb-1">Max actions per hour</label>
            <input
              type="number"
              min="1"
              max="60"
              value={maxActionsPerHour}
              onChange={(e) => setMaxActionsPerHour(Math.max(1, Math.min(60, Number(e.target.value) || 10)))}
              className="w-32 px-3 py-1.5 border border-slate-300 rounded text-sm"
            />
          </div>

          <div>
            <label className="flex items-center gap-3 mb-2">
              <input
                type="checkbox"
                checked={quietHoursEnabled}
                onChange={(e) => setQuietHoursEnabled(e.target.checked)}
                className="w-4 h-4"
              />
              <span className="text-sm text-slate-700">Quiet hours</span>
            </label>
            {quietHoursEnabled && (
              <div className="ml-7 flex items-center gap-2">
                <input
                  type="time"
                  value={quietStart}
                  onChange={(e) => setQuietStart(e.target.value)}
                  className="px-2 py-1 border border-slate-300 rounded text-sm"
                />
                <span className="text-sm text-slate-600">to</span>
                <input
                  type="time"
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(e.target.value)}
                  className="px-2 py-1 border border-slate-300 rounded text-sm"
                />
              </div>
            )}
          </div>

          {initialData.autopilot.last_run_at && (
            <div className="text-xs text-slate-500">
              Last run: {new Date(initialData.autopilot.last_run_at).toLocaleString()} · Actions: {initialData.autopilot.last_actions_count ?? 0}
            </div>
          )}

          <button
            onClick={handleAutopilotSave}
            disabled={isPending || blocked}
            className="px-4 py-2 bg-slate-900 text-white rounded text-sm disabled:opacity-50"
          >
            Save autopilot settings
          </button>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-medium text-slate-800">Execution scopes</h2>
          <div className="flex gap-2">
            <button
              onClick={handleEnableSafeEverywhere}
              className="px-3 py-1.5 bg-slate-100 text-slate-700 rounded text-xs"
            >
              Enable safe scopes everywhere
            </button>
            <button
              onClick={handleDisableDestructiveEverywhere}
              className="px-3 py-1.5 bg-slate-100 text-slate-700 rounded text-xs"
            >
              Disable all destructive scopes
            </button>
          </div>
        </div>

        <div className="space-y-6">
          <div>
            <h3 className="text-sm font-medium text-slate-700 mb-3">Connectors</h3>
            {initialData.connectors.length === 0 ? (
              <p className="text-sm text-slate-500">No connections</p>
            ) : (
              <div className="space-y-4">
                {initialData.connectors.map((conn) => {
                  const current = connectorScopes.get(conn.connectionId) ?? { safe: [], destructive: [] }
                  return (
                    <div key={conn.connectionId} className="border border-slate-200 rounded p-4">
                      <div className="flex items-center justify-between mb-3">
                        <div>
                          <span className="font-medium text-slate-700">{conn.provider}</span>
                          <span className="text-xs text-slate-500 ml-2">({conn.status})</span>
                          {conn.pendingFinishCount > 0 && (
                            <span className="text-xs text-slate-600 ml-2">Pending: {conn.pendingFinishCount}</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div>
                          <div className="text-xs text-slate-600 mb-1">Safe actions</div>
                          <div className="flex flex-wrap gap-2">
                            {SAFE_ACTION_KEYS.map((key) => {
                              const checked = current.safe.includes(key)
                              return (
                                <label key={key} className="flex items-center gap-1 text-xs">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = new Map(connectorScopes)
                                      const c = next.get(conn.connectionId) ?? { safe: [], destructive: [] }
                                      if (e.target.checked) {
                                        c.safe = [...new Set([...c.safe, key])]
                                      } else {
                                        c.safe = c.safe.filter((k) => k !== key)
                                      }
                                      next.set(conn.connectionId, c)
                                      setConnectorScopes(next)
                                      handleScopesSave('connection', conn.connectionId, {
                                        allowed_action_keys: [...c.safe, ...c.destructive],
                                      })
                                    }}
                                    className="w-3 h-3"
                                  />
                                  <span>{key}</span>
                                </label>
                              )
                            })}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-slate-600 mb-1">Destructive actions</div>
                          <div className="flex flex-wrap gap-2">
                            {DESTRUCTIVE_ACTION_KEYS.map((key) => {
                              const checked = current.destructive.includes(key)
                              return (
                                <label key={key} className="flex items-center gap-1 text-xs">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = new Map(connectorScopes)
                                      const c = next.get(conn.connectionId) ?? { safe: [], destructive: [] }
                                      if (e.target.checked) {
                                        c.destructive = [...new Set([...c.destructive, key])]
                                      } else {
                                        c.destructive = c.destructive.filter((k) => k !== key)
                                      }
                                      next.set(conn.connectionId, c)
                                      setConnectorScopes(next)
                                      handleScopesSave('connection', conn.connectionId, {
                                        allowed_action_keys: [...c.safe, ...c.destructive],
                                      })
                                    }}
                                    className="w-3 h-3"
                                  />
                                  <span>{key}</span>
                                </label>
                              )
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-sm font-medium text-slate-700 mb-3">Sidecar devices</h3>
            {initialData.devices.length === 0 ? (
              <p className="text-sm text-slate-500">No devices</p>
            ) : (
              <div className="space-y-3">
                {initialData.devices.map((dev) => {
                  const current = deviceScopes.get(dev.deviceId) ?? { allowedPlanes: [] }
                  return (
                    <div key={dev.deviceId} className="border border-slate-200 rounded p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <span className="font-medium text-slate-700">{dev.label}</span>
                          {dev.revokedAt && <span className="text-xs text-red-600 ml-2">Revoked</span>}
                          {dev.lastSeenAt && (
                            <span className="text-xs text-slate-500 ml-2">
                              Last seen: {new Date(dev.lastSeenAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={async () => {
                            if (confirm('Revoke device token?')) {
                              const res = await fetch('/api/sidecar/device/revoke', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ organizationId, deviceId: dev.deviceId }),
                              })
                              if (res.ok) {
                                window.location.reload()
                              } else {
                                alert('Failed to revoke device')
                              }
                            }
                          }}
                          className="text-xs text-red-600 underline"
                        >
                          Revoke token
                        </button>
                      </div>
                      <div className="text-xs text-slate-600">
                        Allowed planes:{' '}
                        {['sidecar', 'runtime_node'].map((plane) => {
                          const checked = current.allowedPlanes.includes(plane)
                          return (
                            <label key={plane} className="inline-flex items-center gap-1 ml-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  const next = new Map(deviceScopes)
                                  const c = next.get(dev.deviceId) ?? { allowedPlanes: [] }
                                  if (e.target.checked) {
                                    c.allowedPlanes = [...new Set([...c.allowedPlanes, plane])]
                                  } else {
                                    c.allowedPlanes = c.allowedPlanes.filter((p) => p !== plane)
                                  }
                                  next.set(dev.deviceId, c)
                                  setDeviceScopes(next)
                                  handleScopesSave('device', dev.deviceId, {
                                    allowed_planes: c.allowedPlanes,
                                  })
                                }}
                                className="w-3 h-3"
                              />
                              <span>{plane}</span>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Protocol Distribution */}
      <section className="rounded-lg border border-slate-200 bg-white p-6">
        <h2 className="text-lg font-medium text-slate-800 mb-4">Protocol Distribution</h2>
        <div className="space-y-3">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={referenceAttach}
              onChange={(e) => setReferenceAttach(e.target.checked)}
              className="rounded"
            />
            <span className="text-sm text-slate-700">Attach references to outbound artifacts</span>
          </label>
          {referenceAttach && (
            <div className="ml-6 space-y-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={referenceCompact}
                  onChange={(e) => setReferenceCompact(e.target.checked)}
                  className="rounded"
                />
                <span className="text-sm text-slate-700">Allow compact references</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={referenceFull}
                  onChange={(e) => setReferenceFull(e.target.checked)}
                  className="rounded"
                />
                <span className="text-sm text-slate-700">Allow full references</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={referencePreFinal}
                  onChange={(e) => setReferencePreFinal(e.target.checked)}
                  className="rounded"
                />
                <span className="text-sm text-slate-700">Allow pre-final references (soft/firm)</span>
              </label>
            </div>
          )}
          {guardianMode === 'degraded' && (
            <p className="text-xs text-amber-600 ml-6">
              Guardian degraded: Only compact references allowed
            </p>
          )}
          {(guardianMode === 'unsafe' || guardianMode === 'halted') && (
            <p className="text-xs text-red-600 ml-6">
              Guardian {guardianMode}: Reference distribution disabled
            </p>
          )}
          <button
            onClick={async () => {
              startTransition(async () => {
                try {
                  const res = await fetch(`/api/org/${organizationId}/execution/settings/reference`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      attach_references: referenceAttach,
                      allow_compact: referenceCompact,
                      allow_full: referenceFull,
                      allow_pre_final: referencePreFinal,
                    }),
                  })
                  if (res.ok) {
                    setSaveMessage('Reference settings saved')
                    setTimeout(() => setSaveMessage(null), 3000)
                  } else {
                    setSaveMessage('Failed to save')
                  }
                } catch {
                  setSaveMessage('Failed to save')
                }
              })
            }}
            disabled={isPending}
            className="px-4 py-2 bg-slate-900 text-white rounded text-sm disabled:opacity-50"
          >
            Save Reference Settings
          </button>
        </div>
      </section>
    </div>
  )
}
