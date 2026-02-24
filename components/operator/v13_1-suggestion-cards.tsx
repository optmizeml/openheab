'use client'

/**
 * V13.1 — First 60-second suggestion cards.
 * One click: prefills bar and POSTs to /api/operator/command. Tracks suggestion_clicked.
 * V13.2: Max 5 words per card, inline connect buttons, spinner only after 300ms.
 */

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

const LOADING_DELAY_MS = 300

const SUGGESTIONS = [
  { text: 'Fix billing access', id: 'billing' },
  { text: 'Clean inbox', id: 'inbox' },
  { text: 'Close tickets', id: 'support' },
  { text: 'Fix failing tests', id: 'tests' },
]

interface V13_1SuggestionCardsProps {
  organizationId: string
  onPrefill?: (command: string) => void
}

const CONNECT_LABELS: Record<string, string> = {
  billing: 'Billing',
  email: 'Email',
  support: 'Support',
  dev: 'Dev',
}

export function V13_1SuggestionCards({ organizationId, onPrefill }: V13_1SuggestionCardsProps) {
  const [submitting, setSubmitting] = useState<string | null>(null)
  const [showSpinner, setShowSpinner] = useState(false)
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [showTryAnother, setShowTryAnother] = useState(false)
  const [connectPrompt, setConnectPrompt] = useState<{ ctaUrl: string; pendingText: string } | null>(null)
  const router = useRouter()

  useEffect(() => {
    if (submitting) {
      delayRef.current = setTimeout(() => setShowSpinner(true), LOADING_DELAY_MS)
    } else {
      if (delayRef.current) clearTimeout(delayRef.current)
      setShowSpinner(false)
    }
    return () => { if (delayRef.current) clearTimeout(delayRef.current) }
  }, [submitting])

  const handleClick = async (suggestion: (typeof SUGGESTIONS)[0]) => {
    setSubmitting(suggestion.id)
    setShowTryAnother(false)
    onPrefill?.(suggestion.text)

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
        message?: string
        cta_url?: string
        suggested_systems?: string[]
      }

      if (data.status === 'connect_required' && data.cta_url) {
        await fetch('/api/metrics/onboarding-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventType: 'connect_prompt_shown' }),
        }).catch(() => {})
        setConnectPrompt({ ctaUrl: data.cta_url, pendingText: suggestion.text })
        setSubmitting(null)
        return
      }
      if (data.approval_id) {
        router.push('/approvals')
        return
      }
      const needsAnother =
        data.status === 'clarify' ||
        data.status === 'approval_required' ||
        !res.ok
      if (needsAnother) {
        setShowTryAnother(true)
        return
      }
      router.refresh()
    } finally {
      setSubmitting(null)
    }
  }

  if (connectPrompt) {
    const systems = ['billing', 'email', 'support', 'dev']
    return (
      <div className="mb-4">
        <p className="text-sm text-slate-700 mb-2">Connect a system to continue.</p>
        <div className="flex flex-wrap gap-2">
          {systems.map((sys) => (
            <button
              key={sys}
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  sessionStorage.setItem('v13_1_pending_command', connectPrompt.pendingText)
                }
                window.location.href = connectPrompt.ctaUrl
              }}
              className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              {CONNECT_LABELS[sys] ?? sys}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {showTryAnother && (
        <p className="col-span-full text-sm text-amber-700 mb-1" role="status">
          That one needed setup. Try another.
        </p>
      )}
      <p className="col-span-full text-sm font-medium text-slate-700 mb-2">Try one:</p>
      {SUGGESTIONS.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => handleClick(s)}
          disabled={!!submitting}
          className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-4 py-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
        >
          {submitting === s.id && showSpinner ? (
            <span className="inline-flex min-h-[44px] items-center justify-center" aria-busy="true" aria-label="Loading">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" />
            </span>
          ) : (
            s.text
          )}
        </button>
      ))}
    </div>
  )
}
