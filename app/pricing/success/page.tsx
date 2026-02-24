'use client'

/**
 * Post-checkout success: call refresh-plan with session_id then redirect to /app.
 * Ensures plan is unlocked immediately even if webhook hasn't run yet.
 */

import { useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'

export default function PricingSuccessPage() {
  const searchParams = useSearchParams()
  const [status, setStatus] = useState<'loading' | 'done' | 'error'>('loading')

  useEffect(() => {
    const sessionId = searchParams.get('session_id')
    if (!sessionId) {
      setStatus('error')
      return
    }

    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch('/api/billing/refresh-plan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ session_id: sessionId }),
        })
        if (cancelled) return
        if (res.ok) {
          setStatus('done')
          window.location.href = '/app'
          return
        }
        setStatus('error')
      } catch {
        if (!cancelled) setStatus('error')
      }
    })()
    return () => { cancelled = true }
  }, [searchParams])

  if (status === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-red-600 mb-4">Something went wrong. Your payment may still have succeeded.</p>
          <a href="/app" className="text-indigo-600 underline">Go to app</a>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="text-center">
        <p className="text-slate-600">Upgrading your plan…</p>
        <p className="text-sm text-slate-500 mt-2">Redirecting to app.</p>
      </div>
    </div>
  )
}
