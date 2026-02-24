'use client'

/**
 * Shown only when zero successful executions. One-tap suggestions; min 44px.
 */

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'

const LOADING_DELAY_MS = 300
const SUGGESTIONS = [
  { text: 'Fix billing access', id: 'billing' },
  { text: 'Clean inbox', id: 'inbox' },
  { text: 'Close tickets', id: 'support' },
  { text: 'Fix failing tests', id: 'tests' },
]

interface SuggestionButtonsProps {
  organizationId: string
  onCommandSent?: () => void
}

export function SuggestionButtons({ organizationId, onCommandSent }: SuggestionButtonsProps) {
  const [submitting, setSubmitting] = useState<string | null>(null)
  const [showSpinner, setShowSpinner] = useState(false)
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const router = useRouter()

  useEffect(() => {
    if (submitting) {
      delayRef.current = setTimeout(() => setShowSpinner(true), LOADING_DELAY_MS)
    } else {
      if (delayRef.current) clearTimeout(delayRef.current)
      setShowSpinner(false)
    }
    return () => {
      if (delayRef.current) clearTimeout(delayRef.current)
    }
  }, [submitting])

  const handleClick = async (suggestion: (typeof SUGGESTIONS)[0]) => {
    setSubmitting(suggestion.id)
    try {
      await fetch('/api/metrics/onboarding-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventType: 'suggestion_clicked' }),
      }).catch(() => {})

      const res = await fetch('/api/operator/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: suggestion.text }),
      })
      const data = (await res.json()) as {
        status?: string
        approval_id?: string
        command_id?: string
        cta_url?: string
      }

      if (data.status === 'connect_required' && data.cta_url) {
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('v13_1_pending_command', suggestion.text)
        }
        window.location.href = data.cta_url
        return
      }
      if (data.approval_id) {
        router.push('/approvals')
        return
      }
      if (data.status === 'clarify' || data.status === 'approval_required' || data.status === 'system_selection_required') {
        onCommandSent?.()
        router.refresh()
        return
      }
      onCommandSent?.()
      router.refresh()
    } finally {
      setSubmitting(null)
    }
  }

  return (
    <section className="mb-4" aria-label="Suggested actions">
      <p className="text-sm font-medium text-slate-700 mb-2">Try one:</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => handleClick(s)}
            disabled={!!submitting}
            className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 touch-manipulation"
          >
            {submitting === s.id && showSpinner ? (
              <span className="inline-flex min-h-[44px] items-center justify-center" aria-busy aria-label="Loading">
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
              </span>
            ) : (
              s.text
            )}
          </button>
        ))}
      </div>
    </section>
  )
}
