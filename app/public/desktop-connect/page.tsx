/**
 * ExecutionOS v2.5 — Desktop connect. Enter code from mobile. Claim session, load subject + intent.
 */

'use client'

import { useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default function DesktopConnectPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const codeParam = searchParams.get('c') ?? ''
  const [code, setCode] = useState(codeParam)
  const [status, setStatus] = useState<'idle' | 'loading' | 'claimed' | 'error'>('idle')
  const [message, setMessage] = useState('')

  const handleClaim = async () => {
    const c = code.trim().toUpperCase()
    if (!c) {
      setMessage('Enter the code from your mobile device.')
      return
    }
    setStatus('loading')
    setMessage('')
    try {
      const res = await fetch('/api/internal/desktop-handoff/claim', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: c }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setStatus('error')
        setMessage(data.error ?? 'Claim failed.')
        return
      }
      setStatus('claimed')
      setMessage('Session claimed.')
      if (data.subject_type && data.subject_fingerprint) {
        router.push(`/app?subject_type=${encodeURIComponent(data.subject_type)}&subject_fingerprint=${encodeURIComponent(data.subject_fingerprint)}&intended_action=${encodeURIComponent(data.intended_action || 'all_safe')}`)
      } else {
        router.push('/app')
      }
    } catch {
      setStatus('error')
      setMessage('Connection failed.')
    }
  }

  return (
    <main className="min-h-screen bg-white p-4 sm:p-6 max-w-md mx-auto flex flex-col justify-center">
      <h1 className="text-lg font-medium text-slate-900 mb-2">Open on desktop</h1>
      <p className="text-sm text-slate-600 mb-4">
        Enter the code shown on your mobile device. Code expires in 2 minutes.
      </p>
      <input
        type="text"
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 8))}
        placeholder="Code"
        className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono tracking-widest mb-4"
        maxLength={8}
      />
      <button
        type="button"
        onClick={handleClaim}
        disabled={status === 'loading'}
        className="w-full px-4 py-3 bg-slate-900 text-white rounded text-sm disabled:opacity-60"
      >
        {status === 'loading' ? 'Connecting…' : 'Continue'}
      </button>
      {message && (
        <p className={`mt-3 text-sm ${status === 'error' ? 'text-red-600' : 'text-slate-600'}`}>
          {message}
        </p>
      )}
    </main>
  )
}
