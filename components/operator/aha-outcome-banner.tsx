'use client'

import { useState, useEffect, useRef } from 'react'
import { ProofShareModal } from './ProofShareModal'
import { formatReference } from '@/lib/brand/reference-scheme'

const AUTO_DISMISS_MS = 6000

export function AhaOutcomeBanner({ executionEventId }: { executionEventId: string | null }) {
  const [showShareModal, setShowShareModal] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const interacted = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (!executionEventId) return
    fetch('/api/metrics/onboarding-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventType: 'first_success_banner_shown' }),
    }).catch(() => {})
  }, [executionEventId])

  useEffect(() => {
    if (!executionEventId || interacted.current || dismissed) return
    timerRef.current = setTimeout(() => setDismissed(true), AUTO_DISMISS_MS)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [executionEventId, dismissed])

  if (!executionEventId || dismissed) return null
  const ref = formatReference(executionEventId)

  const handleShare = () => {
    interacted.current = true
    if (timerRef.current) clearTimeout(timerRef.current)
    setShowShareModal(true)
    void fetch('/api/metrics/share-opened', { method: 'POST' }).catch(() => {})
  }

  const handleCopyLink = () => {
    interacted.current = true
    if (timerRef.current) clearTimeout(timerRef.current)
    void navigator.clipboard.writeText(ref)
    void fetch('/api/metrics/share-copied', { method: 'POST', body: JSON.stringify({ type: 'reference' }) }).catch(() => {})
  }

  return (
    <>
      <div className="mb-3 min-h-[44px] rounded-lg border border-emerald-200 bg-emerald-50/80 p-3">
        <p className="text-sm font-medium text-slate-800 leading-snug line-clamp-2">All set. Outcome agreed.</p>
        <div className="mt-2 flex items-center gap-3">
          <button
            type="button"
            onClick={handleShare}
            className="min-h-[44px] shrink-0 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Share
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[44px] text-sm font-medium text-slate-600 underline hover:text-slate-800"
          >
            Copy link
          </button>
        </div>
      </div>
      {showShareModal && <ProofShareModal executionEventId={executionEventId} onClose={() => setShowShareModal(false)} />}
    </>
  )
}
