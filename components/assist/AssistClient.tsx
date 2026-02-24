'use client'

/**
 * V14 — Assist UI: create pairing code, list devices, toggle allow actions
 */

import { useState, useEffect, useCallback } from 'react'

interface Device {
  device_id: string
  platform: string
  last_seen_at: string | null
  is_disabled: boolean
  allow_actions: boolean
  created_at: string | null
}

interface AssistClientProps {
  orgId: string
}

export function AssistClient({ orgId }: AssistClientProps) {
  const [devices, setDevices] = useState<Device[]>([])
  const [loading, setLoading] = useState(true)
  const [code, setCode] = useState<string | null>(null)
  const [codeLoading, setCodeLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchDevices = useCallback(async () => {
    try {
      const res = await fetch(`/api/org/${orgId}/assist/devices`)
      const data = (await res.json()) as { devices?: Device[] }
      setDevices(Array.isArray(data.devices) ? data.devices : [])
    } catch {
      setDevices([])
    } finally {
      setLoading(false)
    }
  }, [orgId])

  useEffect(() => {
    fetchDevices()
  }, [fetchDevices])

  const createCode = async () => {
    setCodeLoading(true)
    setError(null)
    setCode(null)
    try {
      const res = await fetch(`/api/org/${orgId}/assist/code`, { method: 'POST' })
      const data = (await res.json()) as { code?: string; error?: string }
      if (!res.ok) {
        setError(data.error ?? 'Failed to create code.')
        return
      }
      setCode(data.code ?? null)
      setTimeout(() => setCode(null), 300000)
    } catch {
      setError('Something went wrong.')
    } finally {
      setCodeLoading(false)
    }
  }

  const setAllowActions = async (deviceId: string, allow: boolean) => {
    try {
      await fetch(`/api/org/${orgId}/assist/devices/${encodeURIComponent(deviceId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allow_actions: allow }),
      })
      await fetchDevices()
    } catch {
      setError('Could not update.')
    }
  }

  const formatLastSeen = (at: string | null) => {
    if (!at) return 'Never'
    const d = new Date(at)
    const now = new Date()
    const diff = (now.getTime() - d.getTime()) / 60000
    if (diff < 1) return 'Just now'
    if (diff < 60) return `${Math.round(diff)} min ago`
    return d.toLocaleDateString()
  }

  return (
    <div className="mt-6 space-y-6">
      <section>
        <h2 className="text-sm font-medium text-slate-700">Add device</h2>
        <p className="mt-1 text-xs text-slate-500">Download the desktop app, then create a code and enter it there.</p>
        <button
          type="button"
          onClick={createCode}
          disabled={codeLoading}
          className="mt-3 min-h-[44px] rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 touch-manipulation"
        >
          {codeLoading ? 'Creating…' : 'Create pairing code'}
        </button>
        {code && (
          <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs text-slate-600">Enter this code in the desktop app:</p>
            <p className="mt-2 font-mono text-xl tracking-widest text-slate-900">{code}</p>
            <p className="mt-1 text-xs text-slate-500">Code expires in 5 minutes.</p>
          </div>
        )}
        {error && <p className="mt-2 text-xs text-amber-700" role="alert">{error}</p>}
      </section>

      <section>
        <h2 className="text-sm font-medium text-slate-700">Paired devices</h2>
        {loading ? (
          <p className="mt-2 text-sm text-slate-500">Loading…</p>
        ) : devices.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No devices paired yet.</p>
        ) : (
          <ul className="mt-2 space-y-2" role="list">
            {devices.map((d) => (
              <li
                key={d.device_id}
                className="flex min-h-[44px] items-center justify-between rounded-lg border border-slate-100 bg-white px-3 py-2"
              >
                <div>
                  <span className="text-sm font-medium text-slate-800">{d.platform}</span>
                  <span className="ml-2 text-xs text-slate-500">Last seen: {formatLastSeen(d.last_seen_at)}</span>
                </div>
                <label className="flex items-center gap-2">
                  <span className="text-xs text-slate-600">Allow actions</span>
                  <input
                    type="checkbox"
                    checked={d.allow_actions}
                    onChange={(e) => setAllowActions(d.device_id, e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                    aria-label={`Allow actions for ${d.platform}`}
                  />
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-slate-500">You can turn off actions anytime. Watch-only mode only suggests steps.</p>
    </div>
  )
}
