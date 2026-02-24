'use client'

/**
 * V13.1 — Auto-resume after connect. On operator load, if sessionStorage has
 * v13_1_pending_command, POST to /api/operator/command, clear key, track
 * command_auto_resumed once, then handle response (approval push or refresh).
 */

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

const PENDING_KEY = 'v13_1_pending_command'

export function V13_1AutoResume() {
  const router = useRouter()
  const didRun = useRef(false)

  useEffect(() => {
    if (didRun.current || typeof window === 'undefined') return
    const pending = sessionStorage.getItem(PENDING_KEY)
    if (!pending) return
    didRun.current = true
    sessionStorage.removeItem(PENDING_KEY)

    const run = async () => {
      try {
        await fetch('/api/metrics/onboarding-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventType: 'command_auto_resumed' }),
        }).catch(() => {})

        const res = await fetch('/api/operator/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: pending }),
        })
        const data = (await res.json()) as {
          status?: string
          approval_id?: string
          cta_url?: string
        }
        if (data.approval_id) {
          router.push('/approvals')
          return
        }
        if (data.status === 'connect_required' && data.cta_url) {
          sessionStorage.setItem(PENDING_KEY, pending)
          window.location.href = data.cta_url
          return
        }
        router.refresh()
      } catch {
        router.refresh()
      }
    }
    void run()
  }, [router])

  return null
}
