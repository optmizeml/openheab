'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertCircle, PlayCircle, HelpCircle, Loader2 } from 'lucide-react'
import { GlobalKillSwitch } from './global-kill-switch'
import { WIDGET_CONTRACTS, getDisabledReason, hasRequiredContext } from '@/lib/executeos/widget-contract'
import { logWidgetClick } from '@/lib/executeos/widget-click-log'

export interface NeedsYouPanelProps {
  reason: string
  instructions: string[]
  runId: string
  goalId: string
  taskId?: string
  runningGoalsCount?: number
  onResume: () => Promise<void>
  onResumed?: () => void
  onCantComplete?: () => void
}

const REASON_LABELS: Record<string, string> = {
  CAPTCHA: 'Verification required',
  '2FA': 'Two-factor code needed',
  confirm_payment: 'Confirm payment',
  pair_browser: 'Pair your browser',
  human_takeover: 'Complete step in browser',
  other: 'Your input needed',
}

/**
 * First-class "Needs you" state: one-tap Continue, Stop All visible, fallback path.
 * Shown when NEEDS_USER_ACTION (CAPTCHA/2FA/confirm payment) or run paused.
 */
export function NeedsYouPanel({
  reason,
  instructions,
  runId,
  goalId,
  taskId,
  runningGoalsCount = 1,
  onResume,
  onResumed,
  onCantComplete,
}: NeedsYouPanelProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const contract = WIDGET_CONTRACTS.continue_resume
  const context = { threadId: goalId, goalId, runId }
  const continueDisabled = !hasRequiredContext(contract, context) || loading
  const continueTooltip = getDisabledReason(contract, context) ?? contract.description

  const reasonLabel = REASON_LABELS[reason] || reason || 'Your input needed'
  const steps = Array.isArray(instructions) && instructions.length > 0
    ? instructions
    : ['Complete the required step in your browser or app.', 'Click Continue when done.']

  const handleContinue = async () => {
    const clientActionId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `resume_${Date.now()}`
    logWidgetClick({
      widgetId: contract.widgetId,
      label: contract.label,
      clientActionId,
      threadId: goalId,
      goalId,
      runId,
      payload: { taskId },
      resolvedContext: { goalId, runId },
    })
    setError(null)
    setLoading(true)
    try {
      const idempotencyKey = `resume-${runId}`
      const res = await fetch('/api/execution/resume', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({ runId, threadId: runId, taskId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = data.error || (res.status === 429 ? 'Too many requests. Wait a moment and try again.' : 'Could not resume. Try again.')
        setError(msg)
        return
      }
      onResumed?.()
    } catch (e: any) {
      setError(e?.message || 'I couldn\'t complete that. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const oneSentence =
    reason === 'CAPTCHA'
      ? 'Complete the verification in your browser, then click Continue.'
      : reason === '2FA'
      ? 'Enter the code from your app or email, then click Continue.'
      : reason === 'confirm_payment'
      ? 'Confirm the payment in the checkout window, then click Continue.'
      : reason === 'pair_browser'
      ? 'Pair your browser extension in Settings → Connectors, then try again.'
      : reason === 'human_takeover'
      ? 'Complete the step in the tab shown, then click Continue.'
      : 'Complete the step in your browser or app, then click Continue.'

  return (
    <Card className="border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50/50 shadow-lg">
      <div className="px-4 pt-3 pb-1 bg-amber-100/80 border-b border-amber-200">
        <p className="text-sm font-medium text-amber-900">Waiting on you — {oneSentence}</p>
      </div>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-100 flex items-center justify-center">
              <AlertCircle className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <CardTitle className="text-base text-amber-900">Needs you</CardTitle>
              <CardDescription className="text-amber-700">{reasonLabel}</CardDescription>
            </div>
          </div>
          {runningGoalsCount > 0 && (
            <GlobalKillSwitch runningGoalsCount={runningGoalsCount} />
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <ol className="list-decimal list-inside text-sm text-slate-700 space-y-1">
          {steps.slice(0, 2).map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>
        {error && (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {taskId && (reason === 'CAPTCHA' || reason === '2FA' || reason === 'human_takeover') && (
            <Button
              variant="outline"
              size="sm"
              asChild
              className="border-amber-300 text-amber-800 hover:bg-amber-50"
            >
              <a href={typeof window !== 'undefined' ? `/browser/tasks/${taskId}` : '#'} target="_blank" rel="noopener noreferrer" aria-label="Open browser task">
                Open browser now
              </a>
            </Button>
          )}
          <Button
            onClick={handleContinue}
            disabled={continueDisabled}
            className="bg-amber-600 hover:bg-amber-700 text-white"
            title={continueTooltip}
            aria-label={contract.label}
            aria-describedby="continue-description"
          >
            {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <PlayCircle className="h-4 w-4 mr-2" />}
            {loading ? 'Resuming now…' : 'Continue'}
          </Button>
          <span id="continue-description" className="sr-only">{continueTooltip}</span>
          {onCantComplete && (
            <Button variant="ghost" size="sm" onClick={onCantComplete} className="text-slate-600">
              <HelpCircle className="h-4 w-4 mr-2" />
              I can&apos;t complete this
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
