/**
 * PUBLIC — Mobile Sidecar Console
 * Mobile web app for when extension isn't possible
 * Requires authentication (SSR)
 */

'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CALM_STATEMENTS } from '@/lib/ux/calm-language'
import { TrustProgress } from '@/components/public/TrustProgress'

export const dynamic = 'force-dynamic'

// Mobile console requires authentication - redirect if not logged in

export default function MobileConsolePage() {
  const router = useRouter()
  const [paired, setPaired] = useState(false)
  const [deviceToken, setDeviceToken] = useState<string | null>(null)
  const [orgId, setOrgId] = useState<string | null>(null)
  const [subjectType, setSubjectType] = useState('web_tab')
  const [subjectFingerprint, setSubjectFingerprint] = useState('')
  const [contextLabel, setContextLabel] = useState('')
  const [providerHint, setProviderHint] = useState('web')
  const [executeResult, setExecuteResult] = useState<string | null>(null)
  const [feedEvents, setFeedEvents] = useState<any[]>([])
  const [pairingMode, setPairingMode] = useState(false)
  const [pairingStatus, setPairingStatus] = useState<'waiting' | 'connected' | 'expired' | 'error' | null>(null)
  const [pasteReference, setPasteReference] = useState('')
  const [resumeUrl, setResumeUrl] = useState<string | null>(null)
  const [desktopCode, setDesktopCode] = useState('')
  const [desktopConnectUrl, setDesktopConnectUrl] = useState('')
  const [desktopExpires, setDesktopExpires] = useState(0)
  const [weeklySummary, setWeeklySummary] = useState<{ week: string; alignments: number; conflicts_detected: number; unresolved_drift: number } | null>(null)

  useEffect(() => {
    // Check if already paired (device token in localStorage)
    const stored = localStorage.getItem('executionos_mobile_device_token')
    const storedOrgId = localStorage.getItem('executionos_mobile_org_id')
    if (stored && storedOrgId) {
      setDeviceToken(stored)
      setOrgId(storedOrgId)
      setPaired(true)
      fetchFeed()
    }
  }, [])

  const handlePair = async () => {
    setPairingMode(true)
    setPairingStatus('waiting')

    try {
      // Create pairing session
      const sessionRes = await fetch('/api/public/pair/session', {
        method: 'POST',
        credentials: 'include',
      })

      if (!sessionRes.ok) {
        if (sessionRes.status === 401) {
          setPairingStatus('error')
          // Redirect to login with return path
          window.location.href = '/auth/login?redirect=' + encodeURIComponent('/public/mobile')
          return
        }
        setPairingStatus('error')
        return
      }

      const sessionData = await sessionRes.json()
      const sessionId = sessionData.session_id

      // Generate device ID
      const deviceId = 'mobile-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10)

      // Claim session
      const claimRes = await fetch('/api/public/pair/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          session_id: sessionId,
          device_id: deviceId,
          device_label: 'Mobile Web',
          device_type: 'mobile_web',
        }),
      })

      if (!claimRes.ok) {
        setPairingStatus('error')
        return
      }

      const claimData = await claimRes.json()
      setDeviceToken(claimData.device_token)
      setOrgId(claimData.organization_id)
      localStorage.setItem('executionos_mobile_device_token', claimData.device_token)
      localStorage.setItem('executionos_mobile_org_id', claimData.organization_id)
      setPaired(true)
      setPairingStatus('connected')
      fetchFeed()
    } catch (e) {
      setPairingStatus('error')
    }
  }

  const handleExecute = async (mode: 'next' | 'all_safe' | 'skill') => {
    if (!deviceToken || !orgId) return

    // Mobile tab context: hostname + context label + provider hint
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'unknown'
    const tabContextHash = hostname + '|' + contextLabel + '|' + providerHint

    try {
      const res = await fetch('/api/sidecar/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + deviceToken,
        },
        credentials: 'omit',
        body: JSON.stringify({
          orgId,
          subject_type: subjectType,
          subject_fingerprint: subjectFingerprint || hostname,
          tab_context: { tab_context_hash: tabContextHash },
          mode,
          maxSteps: mode === 'all_safe' ? 3 : undefined,
        }),
      })

      if (!res.ok) {
        if (res.status === 401) {
          // Token rotated - show reconnect
          localStorage.removeItem('executionos_mobile_device_token')
          localStorage.removeItem('executionos_mobile_org_id')
          setPaired(false)
          setDeviceToken(null)
          setOrgId(null)
          setExecuteResult('Authentication required. Click Reconnect to fix.')
          return
        }
        // Use why-blocked guidance
        try {
          const errorData = await res.json()
          const { explainWhyBlocked } = await import('@/lib/execution/why-blocked')
          const guidance = explainWhyBlocked({
            decision: errorData.decision || errorData.error_code,
            reasonCode: errorData.reasonCode || errorData.error_code,
            guardianMode: errorData.guardianMode,
            scopes: errorData.scopes,
            connectionStatus: errorData.connectionStatus,
            tokenRotated: res.status === 401,
          })
          setExecuteResult(guidance)
        } catch {
          setExecuteResult('Execution failed. Check connection and try again.')
        }
        return
      }

      const data = await res.json()
      setResumeUrl(data.resume_url ?? null)
      if (data.decision === 'enqueued') {
        setExecuteResult('Enqueued (' + (data.plane || 'none') + ')')
        fetchFeed()
      } else if (data.decision === 'blocked_by_scope') {
        // Show recovery guidance
        const { explainWhyBlocked } = await import('@/lib/execution/why-blocked')
        const guidance = explainWhyBlocked({
          decision: 'blocked_by_scope',
          reasonCode: data.reasonCode,
          scopes: data.scopes,
        })
        setExecuteResult(guidance + ' Click Reconnect to enable safe execution.')
      } else if (data.decision === 'blocked_budget' || data.reasonCode === 'budget_exceeded') {
        const { explainWhyBlocked } = await import('@/lib/execution/why-blocked')
        const guidance = explainWhyBlocked({
          decision: 'blocked_budget',
          reasonCode: 'budget_exceeded',
        })
        setExecuteResult(guidance)
      } else if (data.decision === 'manual_login_required') {
        const { explainWhyBlocked } = await import('@/lib/execution/why-blocked')
        const guidance = explainWhyBlocked({
          decision: 'manual_login_required',
          reasonCode: data.reasonCode,
        })
        setExecuteResult(guidance)
      } else {
        const { explainWhyBlocked } = await import('@/lib/execution/why-blocked')
        const guidance = explainWhyBlocked({
          decision: data.decision,
          reasonCode: data.reasonCode,
          guardianMode: data.guardianMode,
        })
        setExecuteResult(guidance || (data.decision || 'Done'))
      }
    } catch (e) {
      setExecuteResult('Execution failed')
    }
  }

  const fetchFeed = async () => {
    if (!deviceToken) return
    try {
      const res = await fetch('/api/sidecar/feed', {
        headers: { Authorization: 'Bearer ' + deviceToken },
        credentials: 'omit',
      })
      if (res.ok) {
        const data = await res.json()
        setFeedEvents(data.events || [])
      }
    } catch {}
  }

  useEffect(() => {
    if (!orgId) return
    let cancelled = false
    fetch(`/api/org/${orgId}/stability/weekly`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.alignments === 'number') {
          setWeeklySummary({
            week: data.week ?? '',
            alignments: data.alignments,
            conflicts_detected: data.conflicts_detected ?? 0,
            unresolved_drift: data.unresolved_drift ?? 0,
          })
        }
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [orgId])

  const handleOpenOnDesktop = async () => {
    try {
      const res = await fetch('/api/internal/desktop-handoff', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject_type: subjectType,
          subject_fingerprint: subjectFingerprint || undefined,
          intended_action: 'all_safe',
        }),
      })
      if (!res.ok) return
      const data = await res.json()
      setDesktopCode(data.code ?? '')
      setDesktopConnectUrl(data.connect_url ?? '')
      setDesktopExpires(data.expires_in_seconds ?? 0)
    } catch {}
  }

  const handleReconnect = async () => {
    // Clear stored tokens
    localStorage.removeItem('executionos_mobile_device_token')
    localStorage.removeItem('executionos_mobile_org_id')
    setPaired(false)
    setDeviceToken(null)
    setOrgId(null)
    
    // If token rotated/revoked, re-pair automatically
    // If missing scopes, this will be handled during pairing (safe scopes created)
    await handlePair()
  }

  if (!paired) {
    return (
      <div className="min-h-screen bg-white p-4">
        <div className="max-w-md mx-auto">
          <h1 className="text-xl font-normal text-slate-900 mb-8 text-center">Mobile Console</h1>
          
          {pairingStatus === 'connected' ? (
            <div className="text-center text-sm text-slate-600">
              Device connected. Refresh to continue.
            </div>
          ) : (
            <div>
              <button
                onClick={handlePair}
                className="w-full px-4 py-3 bg-slate-900 text-white rounded text-sm"
              >
                Pair this device
              </button>
              {pairingStatus === 'error' && (
                <p className="mt-4 text-sm text-red-600">Pairing failed. Try again.</p>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white p-4">
      <div className="max-w-md mx-auto">
        <h1 className="text-xl font-normal text-slate-900 mb-6">Mobile Console</h1>

        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-sm text-slate-700 mb-1">Paste reference</label>
            <input
              type="text"
              value={pasteReference}
              onChange={(e) => {
                const v = e.target.value
                setPasteReference(v)
                const refMatch = v.match(/executionos:\/\/ref\/([a-zA-Z0-9_-]+)/)
                const clearingMatch = v.match(/\/api\/public\/clearing\/([a-zA-Z0-9_-]+)/)
                const id = refMatch?.[1] ?? clearingMatch?.[1]
                if (id) {
                  setSubjectType('execution_reference')
                  setSubjectFingerprint(id)
                }
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              placeholder="executionos://ref/… or clearing URL"
            />
            <p className="mt-1 text-xs text-slate-500">Don&apos;t paste private identifiers.</p>
          </div>

          <div>
            <label className="block text-sm text-slate-700 mb-1">Subject type</label>
            <input
              type="text"
              value={subjectType}
              onChange={(e) => setSubjectType(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              placeholder="web_tab"
            />
          </div>

          <div>
            <label className="block text-sm text-slate-700 mb-1">Subject fingerprint</label>
            <input
              type="text"
              value={subjectFingerprint}
              onChange={(e) => setSubjectFingerprint(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              placeholder="example.com"
            />
          </div>

          <div>
            <label className="block text-sm text-slate-700 mb-1">Context label</label>
            <input
              type="text"
              value={contextLabel}
              onChange={(e) => setContextLabel(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              placeholder="page-name"
            />
          </div>
        </div>

        <div className="space-y-2 mb-6">
          <button
            onClick={() => handleExecute('all_safe')}
            className="w-full px-4 py-3 bg-slate-900 text-white rounded text-sm"
          >
            {CALM_STATEMENTS.runSafeSteps}
          </button>
          <button
            onClick={() => handleExecute('next')}
            className="w-full px-4 py-2 bg-slate-200 text-slate-900 rounded text-sm"
          >
            {CALM_STATEMENTS.runNext}
          </button>
          <button
            onClick={() => handleExecute('skill')}
            className="w-full px-4 py-2 bg-slate-200 text-slate-900 rounded text-sm"
          >
            Run skill
          </button>
          <button
            onClick={handleReconnect}
            className="w-full px-4 py-2 text-slate-600 rounded text-sm border border-slate-300"
          >
            Reconnect
          </button>
        </div>

        {executeResult && (
          <div className="mb-4 space-y-3">
            <div className="p-3 bg-slate-50 rounded text-sm text-slate-700">
              {executeResult}
            </div>
            {resumeUrl && executeResult.includes('paired device') && (
              <div className="space-y-2">
                <a
                  href={resumeUrl}
                  className="block w-full px-4 py-3 bg-slate-900 text-white rounded text-sm text-center"
                >
                  Continue on paired device
                </a>
                <a
                  href="/public/install"
                  className="block w-full px-4 py-2 bg-slate-100 text-slate-800 rounded text-sm text-center border border-slate-200"
                >
                  Install desktop device
                </a>
              </div>
            )}
          </div>
        )}

        <div className="border-t border-slate-200 pt-4 mb-4">
          <h2 className="text-sm font-medium text-slate-900 mb-2">Open on desktop</h2>
          <p className="text-xs text-slate-500 mb-2">Generate a short-lived code. Enter it on your desktop to continue.</p>
          <button
            type="button"
            onClick={handleOpenOnDesktop}
            className="w-full px-4 py-2 bg-slate-100 text-slate-800 rounded text-sm border border-slate-200"
          >
            Generate code
          </button>
          {desktopCode && (
            <div className="mt-2 p-2 bg-slate-50 rounded text-center">
              <p className="font-mono text-lg tracking-widest text-slate-900">{desktopCode}</p>
              <p className="text-xs text-slate-500 mt-1">Valid for 2 minutes</p>
              {desktopConnectUrl && (
                <a href={desktopConnectUrl} className="mt-2 inline-block text-xs text-slate-600 underline">
                  Open desktop link
                </a>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 pt-4">
          <h2 className="text-sm font-medium text-slate-900 mb-2">Trust Progress</h2>
          <TrustProgress currentLevel="verify" previousLevel={null} />
        </div>

        <div className="border-t border-slate-200 pt-4">
          <h2 className="text-sm font-medium text-slate-900 mb-2">{CALM_STATEMENTS.activity}</h2>
          {feedEvents.length === 0 ? (
            <>
              <p className="text-sm text-slate-600 mb-3">Connect a billing provider to verify operational alignment.</p>
              <a href="/app/settings" className="block w-full px-4 py-3 bg-slate-900 text-white rounded text-sm text-center">
                Connect provider
              </a>
            </>
          ) : (
            <div className="space-y-2">
              {feedEvents.slice(0, 10).map((ev) => (
                <div key={ev.id} className="text-xs text-slate-600 p-2 bg-slate-50 rounded">
                  {ev.human_summary || '—'}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 pt-4">
          <h2 className="text-sm font-medium text-slate-900 mb-2">This week</h2>
          <p className="text-sm text-slate-600">
            {weeklySummary != null
              ? `${weeklySummary.alignments} alignments. ${weeklySummary.conflicts_detected} conflicts detected. ${weeklySummary.unresolved_drift} unresolved drift.`
              : `${feedEvents.length} alignments. 0 conflicts detected. 0 unresolved drift.`}
          </p>
        </div>
      </div>
    </div>
  )
}
