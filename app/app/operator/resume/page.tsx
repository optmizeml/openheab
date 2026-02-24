'use client'

import { useSearchParams } from 'next/navigation'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

export default function OperatorResumePage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const code = searchParams.get('code')
  const [status, setStatus] = useState<'loading' | 'done' | 'error'>('loading')

  useEffect(() => {
    if (!code) {
      setStatus('error')
      return
    }
    fetch(`/api/operator/handoff/${code}`)
      .then((r) => r.json())
      .then((data: { redirect_url?: string; error?: string }) => {
        if (data.redirect_url) {
          window.location.href = data.redirect_url
          setStatus('done')
        } else {
          setStatus('error')
        }
      })
      .catch(() => setStatus('error'))
  }, [code])

  if (status === 'error') {
    return (
      <main className="min-h-screen bg-white p-4 max-w-lg mx-auto">
        <p className="text-sm text-slate-600">Invalid or expired link. Open Action required on your device again.</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-white p-4 max-w-lg mx-auto">
      <p className="text-sm text-slate-600">Continue on paired device.</p>
      <p className="text-xs text-slate-500 mt-2">Redirecting…</p>
    </main>
  )
}
