'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

export function PacksPageClient({ orgId }: { orgId: string }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const installCode = searchParams.get('install')
  const src = searchParams.get('src')
  const [status, setStatus] = useState<'idle' | 'installing' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState<string | null>(null)
  const doneRef = useRef(false)

  useEffect(() => {
    if (!installCode || doneRef.current) return
    doneRef.current = true
    setStatus('installing')
    fetch(`/api/org/${orgId}/packs/install`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pack_code: installCode, ...(src === 'public' ? { by: null } : {}) }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setStatus('error')
          setMessage(data.error === 'Pack not found' ? 'Pack not found.' : 'Install failed.')
          return
        }
        setStatus('done')
        if (data.status === 'connect_required' && data.cta_url) {
          window.location.href = data.cta_url
          return
        }
        if (data.status === 'needs_choice' && data.approval_id) {
          router.push(`/app/operator?approval=${data.approval_id}`)
          return
        }
        if (data.status === 'awaiting_approval' && data.approval_id) {
          router.push(`/app/operator?approval=${data.approval_id}`)
          return
        }
      })
      .catch(() => {
        setStatus('error')
        setMessage('Install failed.')
      })
      .finally(() => {
        const u = new URL(window.location.href)
        u.searchParams.delete('install')
        u.searchParams.delete('src')
        window.history.replaceState({}, '', u.pathname + u.search)
      })
  }, [installCode, orgId, src, router])

  if (installCode && (status === 'installing' || status === 'done')) {
    return (
      <p className="text-sm text-slate-600">
        {status === 'installing' ? 'Installing pack…' : 'Done. Check approvals to turn on.'}
      </p>
    )
  }
  if (status === 'error' && message) {
    return <p className="text-sm text-amber-700">{message}</p>
  }

  return (
    <div className="text-sm text-slate-600">
      <p>Install packs from the directory to add routines in one step.</p>
      <a href="/public/packs" className="mt-2 inline-block text-slate-900 underline">
        Browse packs
      </a>
    </div>
  )
}
