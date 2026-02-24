'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { SystemPickerCard } from './SystemPickerCard'
import { SystemOverridePill } from './SystemOverridePill'

const LOADING_DELAY_MS = 300

export function OperatorCommandBar() {
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showSpinner, setShowSpinner] = useState(false)
  const delayRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [systemSelection, setSystemSelection] = useState<{
    commandId: string
    options: Array<{ id: string; displayName: string }>
  } | null>(null)
  const [overrideInfo, setOverrideInfo] = useState<{
    commandId: string
    currentSystem: string
    options: Array<{ id: string; displayName: string }>
  } | null>(null)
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

  // V7: Listen for prefill command event
  useEffect(() => {
    const handlePrefill = (e: CustomEvent<{ command: string }>) => {
      setText(e.detail.command)
    }
    window.addEventListener('prefill-command', handlePrefill as EventListener)
    return () => {
      window.removeEventListener('prefill-command', handlePrefill as EventListener)
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || submitting) return
    setSubmitting(true)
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
        error?: string
        cta_url?: string
        cta_text?: string
        systemOptions?: Array<{ id: string; displayName: string }>
        connectOptions?: Array<{ type: string; label: string }>
        system_override_available?: boolean
        override_options?: Array<{ id: string; displayName: string }>
      }
      if (!res.ok) {
        setSubmitting(false)
        return
      }
      
      // V12.1: Handle system selection required
      if (data.status === 'system_selection_required' && data.command_id && data.systemOptions) {
        setSystemSelection({
          commandId: data.command_id,
          options: data.systemOptions,
        })
        setSubmitting(false)
        return
      }

      // V12.2: Handle override option
      if (data.status === 'executed' && data.system_override_available && data.command_id && data.override_options) {
        // Find current system from override options (first one is likely the selected one)
        const currentSystem = data.override_options[0]?.displayName || 'system'
        setOverrideInfo({
          commandId: data.command_id,
          currentSystem,
          options: data.override_options,
        })
      }
      
      setText('')
      if (data.status === 'guided_setup' && data.cta_url) {
        router.push(data.cta_url)
      } else if (data.approval_id) {
        router.push('/approvals')
      } else {
        router.refresh()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSystemSelect = async (systemId: string) => {
    if (!systemSelection) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/operator/system-select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          commandId: systemSelection.commandId,
          selectedSystemId: systemId,
        }),
      })

      const data = (await res.json()) as {
        status?: string
        approval_id?: string
        message?: string
        error?: string
        cta_url?: string
        cta_text?: string
      }

      if (res.ok) {
        setSystemSelection(null)
        if (data.approval_id) {
          router.push('/approvals')
        } else {
          router.refresh()
        }
      }
    } catch (e) {
      console.error('[SystemSelect]', e)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="mb-4 flex w-full items-center gap-2 rounded-lg border border-slate-300 bg-white min-h-[52px] pl-3 pr-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Handle this."
          className="min-h-[44px] flex-1 border-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-0"
          disabled={submitting}
          aria-label="Tell the operator what to do"
        />
        <div className="flex min-h-[44px] shrink-0 items-center">
          {showSpinner && submitting ? (
            <span className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-slate-600" aria-hidden />
          ) : (
            <button
              type="submit"
              disabled={!text.trim() || submitting}
              className="min-h-[44px] min-w-[44px] rounded-md bg-slate-900 px-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 disabled:hover:bg-slate-900"
              aria-label="Submit"
            >
              Go
            </button>
          )}
        </div>
      </form>
      
      {/* V12.1: System selection picker */}
      {systemSelection && (
        <SystemPickerCard
          commandId={systemSelection.commandId}
          options={systemSelection.options}
          onSelect={handleSystemSelect}
        />
      )}

      {/* V12.2: System override pill */}
      {overrideInfo && (
        <SystemOverridePill
          currentSystem={overrideInfo.currentSystem}
          commandId={overrideInfo.commandId}
          overrideOptions={overrideInfo.options}
          onSystemChange={handleSystemSelect}
        />
      )}
    </>
  )
}
