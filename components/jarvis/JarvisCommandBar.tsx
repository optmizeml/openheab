'use client'

/**
 * V13.9 — Single command + Go. Instant "Working…" (0ms). Spinner only if >300ms.
 * First success: auto-open ProofShareModal once. More "•••" desktop. Optional voice (mobile).
 */

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AhaOutcomeBanner } from '@/components/operator/aha-outcome-banner'
import { ProofShareModal } from '@/components/operator/ProofShareModal'
import { SystemPickerCard } from '@/components/operator/SystemPickerCard'
import { ApprovalInlineRow } from './ApprovalInlineRow'
import { ConnectInlineButtons } from './ConnectInlineButtons'
import { ClarifyInline } from './ClarifyInline'
import { JarvisVoiceButton } from './JarvisVoiceButton'
import type { ApprovalInlineItem } from './ApprovalInlineRow'

const LOADING_DELAY_MS = 300
const FIRST_SUCCESS_MODAL_KEY = 'v13_9_first_success_modal_shown'

interface JarvisCommandBarProps {
  orgId: string
  /** Server: had zero successful executions before this load. Used to auto-open proof on first success. */
  hasZeroSuccessfulExecutions?: boolean
}

type ResponseState =
  | { type: 'idle' }
  | { type: 'executed'; executionEventId: string | null; autoOpenProof?: boolean }
  | { type: 'approval_required'; approvalId: string }
  | { type: 'connect_required'; ctaUrl: string; pendingCommand: string }
  | { type: 'needs_choice'; commandId: string; options: Array<{ id: string; displayName: string }> }
  | { type: 'clarify'; message: string; questions: Array<{ question: string; options?: string[] }> }
  | { type: 'error'; message: string }

export function JarvisCommandBar({ orgId, hasZeroSuccessfulExecutions = false }: JarvisCommandBarProps) {
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [workingLabel, setWorkingLabel] = useState<'idle' | 'working' | 'error'>('idle')
  const [showSpinner, setShowSpinner] = useState(false)
  const [responseState, setResponseState] = useState<ResponseState>({ type: 'idle' })
  const [inlineApproval, setInlineApproval] = useState<ApprovalInlineItem | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const router = useRouter()

  useEffect(() => {
    if (submitting) {
      setWorkingLabel('working')
      delayRef.current = setTimeout(() => setShowSpinner(true), LOADING_DELAY_MS)
    } else {
      if (delayRef.current) clearTimeout(delayRef.current)
      setShowSpinner(false)
      if (workingLabel === 'working') setWorkingLabel('idle')
    }
    return () => {
      if (delayRef.current) clearTimeout(delayRef.current)
    }
  }, [submitting])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || submitting) return
    setSubmitting(true)
    setResponseState({ type: 'idle' })
    setInlineApproval(null)
    setWorkingLabel('working')

    try {
      const res = await fetch('/api/operator/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      })
      const data = (await res.json()) as {
        status?: string
        approval_id?: string
        command_id?: string
        message?: string
        execution_event_id?: string | null
        cta_url?: string
        systemOptions?: Array<{ id: string; displayName: string }>
        questions?: Array<{ question: string; options?: string[] }>
      }

      if (!res.ok) {
        setWorkingLabel('idle')
        setResponseState({ type: 'error', message: 'I stopped to keep this safe.' })
        setSubmitting(false)
        return
      }

      if (data.status === 'executed') {
        setText('')
        setWorkingLabel('idle')
        const executionEventId = data.execution_event_id ?? null
        setResponseState({ type: 'executed', executionEventId })
        const isFirstSuccess = hasZeroSuccessfulExecutions && executionEventId
        if (isFirstSuccess && typeof window !== 'undefined') {
          const alreadyShown = sessionStorage.getItem(FIRST_SUCCESS_MODAL_KEY)
          if (!alreadyShown) {
            sessionStorage.setItem(FIRST_SUCCESS_MODAL_KEY, '1')
            setResponseState({ type: 'executed', executionEventId, autoOpenProof: true })
          }
        }
        router.refresh()
        setSubmitting(false)
        return
      }

      if (data.status === 'approval_required' && data.approval_id) {
        setText('')
        setWorkingLabel('idle')
        try {
          const listRes = await fetch(`/api/org/${orgId}/operator/approvals?limit=50`)
          const list = (await listRes.json()) as ApprovalInlineItem[]
          const found = Array.isArray(list) ? list.find((a) => a.id === data.approval_id) : null
          if (found) {
            setInlineApproval({
              id: found.id,
              subject_type: found.subject_type,
              approval_type: found.approval_type,
              reason_statement: found.reason_statement,
              explanation: found.explanation,
              requested_action_family: found.requested_action_family,
            })
          }
        } catch {
          router.refresh()
        }
        setResponseState({ type: 'approval_required', approvalId: data.approval_id })
        setSubmitting(false)
        return
      }

      if (data.status === 'connect_required' && data.cta_url) {
        setText('')
        setWorkingLabel('idle')
        setResponseState({
          type: 'connect_required',
          ctaUrl: data.cta_url,
          pendingCommand: trimmed,
        })
        setSubmitting(false)
        return
      }

      if (data.status === 'system_selection_required' && data.command_id && data.systemOptions) {
        setText('')
        setWorkingLabel('idle')
        setResponseState({
          type: 'needs_choice',
          commandId: data.command_id,
          options: data.systemOptions.slice(0, 3),
        })
        setSubmitting(false)
        return
      }

      if (data.status === 'clarify') {
        setWorkingLabel('idle')
        setResponseState({
          type: 'clarify',
          message: data.message ?? 'Need a bit more information.',
          questions: data.questions ?? [],
        })
        setSubmitting(false)
        return
      }

      setWorkingLabel('idle')
      router.refresh()
    } catch {
      setResponseState({ type: 'error', message: 'I stopped to keep this safe.' })
      setWorkingLabel('error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSystemSelect = async (systemId: string) => {
    if (responseState.type !== 'needs_choice') return
    setSubmitting(true)
    setWorkingLabel('working')
    try {
      const res = await fetch('/api/operator/system-select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commandId: responseState.commandId,
          selectedSystemId: systemId,
        }),
      })
      const data = (await res.json()) as { approval_id?: string }
      setResponseState({ type: 'idle' })
      if (data.approval_id) {
        router.push('/approvals')
      } else {
        router.refresh()
      }
    } catch {
      setSubmitting(false)
    } finally {
      setSubmitting(false)
    }
  }

  const handleApprovalResolved = () => {
    setInlineApproval(null)
    setResponseState({ type: 'idle' })
    router.refresh()
  }

  const [showProofModal, setShowProofModal] = useState(false)
  const didAutoOpen = useRef(false)
  useEffect(() => {
    if (responseState.type !== 'executed' || !responseState.executionEventId || didAutoOpen.current) return
    if (responseState.autoOpenProof) {
      didAutoOpen.current = true
      setShowProofModal(true)
    }
  }, [responseState])

  return (
    <>
      <div className="sticky top-0 z-10 -mx-4 bg-white/95 backdrop-blur sm:mx-0 px-4 pt-2 pb-1">
        <form onSubmit={handleSubmit} className="flex w-full max-w-lg items-center gap-2">
          <JarvisVoiceButton onResult={(t) => setText((prev) => (prev ? `${prev} ${t}` : t))} disabled={submitting} />
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Handle this."
            className="min-h-[44px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-300 focus:border-transparent"
            disabled={submitting}
            aria-label="Tell Jarvis what to do"
          />
          <div className="flex min-h-[44px] shrink-0 items-center gap-1">
            {showSpinner && submitting ? (
              <span
                className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600"
                aria-hidden
              />
            ) : (
              <button
                type="submit"
                disabled={!text.trim() || submitting}
                className="min-h-[44px] min-w-[44px] rounded-lg bg-slate-900 px-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 touch-manipulation"
                aria-label="Go"
              >
                Go
              </button>
            )}
            {/* Desktop: More */}
            <div className="hidden md:block relative">
              <button
                type="button"
                onClick={() => setMoreOpen((o) => !o)}
                className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 touch-manipulation text-lg leading-none"
                aria-label="More"
                aria-expanded={moreOpen}
              >
                ⋯
              </button>
              {moreOpen && (
                <>
                  <div className="fixed inset-0 z-40" aria-hidden onClick={() => setMoreOpen(false)} />
                  <div className="absolute right-0 top-full mt-1 z-50 min-w-[160px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                    <Link href="/app/routines" className="block px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 min-h-[44px] flex items-center">Routines</Link>
                    <Link href="/public/packs" className="block px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 min-h-[44px] flex items-center">Packs</Link>
                    <Link href="/public/templates" className="block px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 min-h-[44px] flex items-center">Templates</Link>
                    <Link href="/app/approvals" className="block px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 min-h-[44px] flex items-center">Action required</Link>
                    <Link href="/app/assist" className="block px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 min-h-[44px] flex items-center">Assist</Link>
                    <Link href="/app/operator" className="block px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 min-h-[44px] flex items-center">Advanced</Link>
                  </div>
                </>
              )}
            </div>
          </div>
        </form>
        {/* Instant feedback: Working… (0ms) */}
        {workingLabel === 'working' && (
          <p className="text-xs text-slate-500 mt-1 pl-1" role="status">Working…</p>
        )}
        {responseState.type === 'error' && (
          <p className="text-xs text-amber-700 mt-1 pl-1" role="alert">{responseState.message}</p>
        )}
      </div>

      {/* Executed: AhaOutcomeBanner; first success auto-open ProofShareModal */}
      {showProofModal && responseState.type === 'executed' && responseState.executionEventId && (
        <ProofShareModal
          executionEventId={responseState.executionEventId}
          onClose={() => setShowProofModal(false)}
        />
      )}
      {responseState.type === 'executed' && responseState.executionEventId && (
        <div className="mb-3">
          <AhaOutcomeBanner executionEventId={responseState.executionEventId} />
        </div>
      )}

      {responseState.type === 'approval_required' && inlineApproval && (
        <div className="mb-3">
          <ApprovalInlineRow
            approval={inlineApproval}
            orgId={orgId}
            onResolved={handleApprovalResolved}
          />
        </div>
      )}

      {responseState.type === 'connect_required' && (
        <ConnectInlineButtons
          ctaUrl={responseState.ctaUrl}
          pendingCommand={responseState.pendingCommand}
        />
      )}

      {responseState.type === 'needs_choice' && (
        <SystemPickerCard
          commandId={responseState.commandId}
          options={responseState.options}
          onSelect={handleSystemSelect}
        />
      )}

      {responseState.type === 'clarify' && (
        <ClarifyInline
          message={responseState.message}
          questions={responseState.questions}
          onTryAgain={() => setResponseState({ type: 'idle' })}
        />
      )}
    </>
  )
}
