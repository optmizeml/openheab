/**
 * PUBLIC — 60 Second Install Experience
 * Single clean page. No marketing. No signups. Just infrastructure.
 * Supports seamless pairing via ?pair=1 query param
 */

'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default function PublicInstallPage() {
  const chromeStoreLink = process.env.NEXT_PUBLIC_CHROME_STORE_LINK || '#'
  const runtimeNodeLink = process.env.NEXT_PUBLIC_RUNTIME_NODE_LINK || '#'
  const [pairingMode, setPairingMode] = useState(false)
  const [pairingStatus, setPairingStatus] = useState<'waiting' | 'connected' | 'expired' | 'error' | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [guidance, setGuidance] = useState<string>('')
  const [pollCount, setPollCount] = useState(0)
  const [pollInterval, setPollInterval] = useState<NodeJS.Timeout | null>(null)

  useEffect(() => {
    // Check for ?pair=1 query param
    const params = new URLSearchParams(window.location.search)
    if (params.get('pair') === '1') {
      setPairingMode(true)
      setPairingStatus('waiting')
      // Check for existing valid session first
      checkExistingSession()
    }

    return () => {
      // Cleanup polling on unmount
      if (pollInterval) {
        clearInterval(pollInterval)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const checkExistingSession = async () => {
    // Try to get session from cookie (if exists)
    // If valid unclaimed session exists, reuse it
    try {
      const res = await fetch('/api/public/pair/session', {
        method: 'POST',
        credentials: 'include',
      })
      if (res.ok) {
        const data = await res.json()
        setSessionId(data.session_id)
        // Start polling for claim status
        startPolling(data.session_id)
      } else {
        if (res.status === 401) {
          setPairingStatus('error')
          setGuidance('Sign in to pair this device.')
        } else {
          setPairingStatus('error')
          setGuidance('Failed to create pairing session. Refresh this page.')
        }
      }
    } catch {
      setPairingStatus('error')
      setGuidance('Failed to create pairing session. Refresh this page.')
    }
  }

  const startPolling = (sid: string) => {
    let count = 0
    const maxPolls = 90 // 90 seconds max
    let currentInterval = 1000 // Start with 1s intervals
    let timeoutId: NodeJS.Timeout | null = null

    const poll = async () => {
      if (count >= maxPolls) {
        setPairingStatus('expired')
        setGuidance('Timed out. Keep the extension open and press Pair again.')
        return
      }

      try {
        const res = await fetch(`/api/public/pair/session/status?session_id=${sid}`, {
          credentials: 'include',
        })
        if (res.ok) {
          const data = await res.json()
          
          if (data.status === 'claimed') {
            setPairingStatus('connected')
            setGuidance(data.guidance || 'Device connected successfully')
            if (timeoutId) clearTimeout(timeoutId)
            return
          }
          
          if (data.status === 'expired') {
            setPairingStatus('expired')
            setGuidance(data.guidance || 'Pairing timed out. Keep the extension open and press Pair again.')
            if (timeoutId) clearTimeout(timeoutId)
            return
          }

          if (data.status === 'not_found' || data.status === 'error') {
            setPairingStatus('error')
            setGuidance(data.guidance || 'Session not found. Refresh this page.')
            if (timeoutId) clearTimeout(timeoutId)
            return
          }

          // Update guidance
          setGuidance(data.guidance || 'Open the extension and press Pair')
        }

        count++
        setPollCount(count)

        // Slow down polling after 15 seconds (15 polls)
        if (count === 15) {
          currentInterval = 2000 // Switch to 2s intervals
        }

        // Continue polling
        timeoutId = setTimeout(poll, currentInterval)
        setPollInterval(timeoutId)
      } catch {
        count++
        setPollCount(count)
        if (count < maxPolls) {
          timeoutId = setTimeout(poll, currentInterval)
          setPollInterval(timeoutId)
        } else {
          setPairingStatus('expired')
          setGuidance('Timed out. Keep the extension open and press Pair again.')
        }
      }
    }

    poll()
  }

  if (pairingMode && pairingStatus === 'connected') {
    return (
      <div className="min-h-screen bg-white">
        <div className="max-w-xl mx-auto px-6 py-16">
          <h1 className="text-2xl font-normal text-slate-900 mb-12 text-center">
            Device connected — you can close this tab.
          </h1>
        </div>
      </div>
    )
  }

  if (pairingMode && (pairingStatus === 'waiting' || pairingStatus === 'expired' || pairingStatus === 'error')) {
    return (
      <div className="min-h-screen bg-white">
        <div className="max-w-xl mx-auto px-6 py-16">
          <h1 className="text-2xl font-normal text-slate-900 mb-12 text-center">
            {pairingStatus === 'waiting' ? 'Waiting for extension…' : pairingStatus === 'expired' ? 'Pairing timed out' : 'Pairing failed'}
          </h1>
          <p className="text-sm text-slate-600 text-center mb-4">
            {guidance || 'Open the extension panel and click "Pair"'}
          </p>
          {pairingStatus === 'expired' && (
            <button
              onClick={() => {
                setPairingStatus('waiting')
                setPollCount(0)
                checkExistingSession()
              }}
              className="mx-auto block px-4 py-2 bg-slate-900 text-white rounded text-sm"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-xl mx-auto px-6 py-16">
        {/* Single sentence headline */}
        <h1 className="text-2xl font-normal text-slate-900 mb-12 text-center">
          Make independent systems agree on what happened.
        </h1>

        {/* Three steps only */}
        <div className="space-y-8 mb-12">
          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-sm font-medium">
              1
            </div>
            <div className="flex-1">
              <div className="font-medium text-slate-900 mb-1">Install extension</div>
              <a
                href={chromeStoreLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-slate-600 underline"
              >
                Chrome Web Store
              </a>
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-sm font-medium">
              2
            </div>
            <div className="flex-1">
              <div className="font-medium text-slate-900 mb-1">Open extension</div>
              <div className="text-sm text-slate-600">
                Click the extension icon to open the panel.
              </div>
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center text-sm font-medium">
              3
            </div>
            <div className="flex-1">
              <div className="font-medium text-slate-900 mb-1">Click Pair</div>
              <div className="text-sm text-slate-600">
                Click "Pair" to connect instantly.
              </div>
              {runtimeNodeLink !== '#' && (
                <a
                  href={runtimeNodeLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-slate-600 underline mt-1 block"
                >
                  Runtime node (optional)
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Live demo GIF placeholder - will be replaced with actual GIF */}
        <div className="border border-slate-200 rounded-lg bg-slate-50 aspect-video mb-12 flex items-center justify-center">
          <div className="text-sm text-slate-500">Demo: Extension execution flow</div>
        </div>

        {/* Verification utility - minimal */}
        <div className="border-t border-slate-200 pt-8">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const input = (e.target as HTMLFormElement).querySelector('input') as HTMLInputElement
              const value = input.value.trim()
              if (value) {
                window.location.href = `/verify/event/${value}`
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              placeholder="Verify execution event"
              className="flex-1 px-3 py-2 border border-slate-300 rounded text-sm"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 text-white rounded text-sm"
            >
              Verify
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
