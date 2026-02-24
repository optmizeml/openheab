'use client'

/**
 * V13.10 — SSE timeline for Jarvis. Subscribes to /api/operator/stream, merges with context (last blocked).
 * Never shows internal ids. Buttons ≥44px. Calm copy.
 */

import { useState, useEffect, useRef } from 'react'

export type StreamTimelineState = 'idle' | 'executing' | 'blocked' | 'completed'

interface JarvisStreamClientProps {
  orgId: string
  /** Last blocked reason from server context (no ids). */
  lastBlockedReason?: string | null
  /** Optional: max blocks to show (mobile limit 6). Default 6. */
  maxBlocks?: number
}

const FORBIDDEN_KEYS = ['org_id', 'organization_id', 'approval_id', 'execution_event_id', 'id']

function sanitizeMessage(data: Record<string, unknown>): string {
  const status = typeof data.status === 'string' ? data.status : ''
  const event = typeof data.event === 'string' ? data.event : ''
  if (event === 'blocked' && typeof data.reason === 'string') return data.reason
  if (status === 'connected') return 'Connected'
  if (event === 'executing') return 'Working…'
  if (event === 'completed') return 'Done'
  if (event === 'awaiting_approval') return 'Waiting for your go-ahead'
  return status || event || 'Updated'
}

export function JarvisStreamClient({
  orgId,
  lastBlockedReason = null,
  maxBlocks = 6,
}: JarvisStreamClientProps) {
  const [timelineState, setTimelineState] = useState<StreamTimelineState>('idle')
  const [messages, setMessages] = useState<string[]>([])
  const [lastBlocked, setLastBlocked] = useState<string | null>(lastBlockedReason ?? null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    setLastBlocked(lastBlockedReason ?? null)
  }, [lastBlockedReason])

  useEffect(() => {
    const url = `/api/operator/stream?org_id=${encodeURIComponent(orgId)}`
    const ac = new AbortController()
    abortRef.current = ac

    let buffer = ''
    fetch(url, { credentials: 'include', signal: ac.signal })
      .then((res) => {
        if (!res.ok) return
        const reader = res.body?.getReader()
        if (!reader) return
        const r: ReadableStreamDefaultReader<Uint8Array> = reader
        const decoder = new TextDecoder()
        const read = () => {
          r.read()
            .then(({ done, value }) => {
              if (done) return
              buffer += decoder.decode(value, { stream: true })
              const lines = buffer.split('\n')
              buffer = lines.pop() ?? ''
              for (const line of lines) {
                if (line.startsWith('data: ')) {
                  try {
                    const data = JSON.parse(line.slice(6)) as Record<string, unknown>
                    FORBIDDEN_KEYS.forEach((k) => {
                      if (k in data) delete data[k]
                    })
                    const event = data.event as string
                    if (event === 'executing' || event === 'completed' || event === 'blocked' || event === 'awaiting_approval') {
                      setTimelineState(
                        event === 'completed' ? 'completed' : event === 'blocked' || event === 'awaiting_approval' ? 'blocked' : 'executing'
                      )
                      setMessages((prev) => {
                        const next = [...prev, sanitizeMessage(data)].slice(-maxBlocks)
                        return next
                      })
                    }
                    if (event === 'blocked' && typeof data.reason === 'string') {
                      setLastBlocked(data.reason)
                    }
                  } catch {
                    // ignore malformed; never render raw payload
                  }
                }
              }
              read()
            })
            .catch(() => {
              // Stream error: degrade gracefully; command bar stays usable
            })
        }
        read()
      })
      .catch(() => {
        // Connection/auth error: degrade gracefully; command bar stays usable
      })

    return () => {
      ac.abort()
      abortRef.current = null
    }
  }, [orgId, maxBlocks])

  const displayBlocked = lastBlocked ?? (timelineState === 'blocked' ? 'Paused by safety.' : null)
  const hasUpdates = messages.length > 0 || displayBlocked

  if (!hasUpdates) return null

  return (
    <div className="rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2 text-sm text-slate-600">
      {displayBlocked && (
        <p className="mb-1" data-testid="jarvis-last-blocked">
          {displayBlocked}
        </p>
      )}
      {messages.length > 0 && (
        <ul className="list-disc list-inside space-y-0.5" aria-label="Updates">
          {messages.slice(-3).map((msg, i) => (
            <li key={i}>{msg}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
