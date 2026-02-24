'use client'

/**
 * Single OS Panel driven by deriveUiState. Replaces ad-hoc NeedsYou, Clarify, Approval panels.
 * CTAs map to exactly one backend: APPROVE -> /api/execution/approve, CONTINUE -> /api/execution/resume, etc.
 */

import React from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import type { UiState } from '@/lib/executeos/ui-state'
import { getHumanExplanation } from '@/lib/executeos/human-state-explanations'
import { ApprovalPanel } from './approval-panel'
import { ClarifyIntentPanel } from './clarify-intent-panel'
import { RetryInfoFetcher } from './retry-info-fetcher'
import type { ClarificationOptionDisplay } from './clarify-intent-panel'
import { GlobalKillSwitch } from './global-kill-switch'

export interface OsPanelProps {
  uiState: UiState
  onApprove: (payload: { intentEnvelope: unknown; goalId?: string; runId?: string }) => Promise<void>
  onContinue: (payload: { runId: string; goalId: string; taskId?: string }) => Promise<void>
  onClarify: (payload: { goalId: string; runId: string; override: { id: string; intentText: string; title?: string } }) => Promise<void>
  onStop: () => void
  onRetryStream: (payload: { goalId?: string; runId?: string }) => void
  onEditRequest: () => void
  onShowProof?: (goalId?: string, runId?: string) => void
  /** Share: opens artifact modal (secondary action). */
  onShare?: (payload: { goalId: string; runId: string; goalTitle?: string }) => void
  /** Export trace: download JSON or navigate to /goals/[id]/trace. Called with goalId and optional runId. */
  onExportTrace?: (goalId: string, runId?: string | null) => void | Promise<void>
  /** When reason is pair_browser, called when user clicks "Open Settings → Browser" */
  onOpenSettingsBrowser?: () => void
  /** When upgrade required (CONFIRMATION): open pricing or checkout */
  onUpgrade?: () => void
  /** When upgrade required: dismiss and return to idle */
  onDismissUpgrade?: () => void
  runningGoalsCount?: number
}

export function OsPanel({
  uiState,
  onApprove,
  onContinue,
  onClarify,
  onStop,
  onRetryStream,
  onEditRequest,
  onShowProof,
  onShare,
  onExportTrace,
  onOpenSettingsBrowser,
  onUpgrade,
  onDismissUpgrade,
  runningGoalsCount = 1,
}: OsPanelProps) {
  // RULE: Never return null - always show something to prevent blank UI
  // IDLE is only shown when truly idle (no active submission)
  if (uiState.status === 'IDLE') {
    // Return empty div instead of null to maintain DOM structure
    return <div className="hidden" aria-hidden="true" />
  }

  if (uiState.status === 'PLANNING') {
    return (
      <div className="px-4 py-2 border-b bg-slate-50 flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
        <span className="text-sm text-slate-600">{uiState.message}</span>
      </div>
    )
  }

  if (uiState.status === 'APPROVAL_REQUIRED') {
    const payload = uiState.primaryCta.payload as { intentEnvelope?: unknown; goalId?: string; runId?: string } | undefined
    return (
      <ApprovalPanel
        message={uiState.message}
        planPreview={uiState.planPreview as string | { steps?: string[] } | null | undefined}
        intentEnvelope={payload?.intentEnvelope ?? uiState.intentEnvelope}
        goalId={payload?.goalId}
        runId={payload?.runId}
        onApprove={(p) => onApprove(p)}
        onEditRequest={onEditRequest}
        approveLabel={uiState.primaryCta.label}
        editLabel={uiState.secondaryCta?.label ?? 'Edit request'}
      />
    )
  }

  if (uiState.status === 'EXECUTING') {
    return (
      <div className="px-4 py-2 border-b bg-slate-50 flex items-center justify-between gap-2">
        {/* RULE 6: Visual continuity - step timeline anchor */}
        <div className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
          <span className="text-sm text-slate-600">{uiState.message}</span>
        </div>
        <div className="flex gap-2">
          {uiState.primaryCta.action === 'RETRY_STREAM' && (
            <Button variant="outline" size="sm" onClick={() => onRetryStream(uiState.primaryCta.payload as any)}>
              {uiState.primaryCta.label}
            </Button>
          )}
          {uiState.secondaryCta?.action === 'STOP' && (
            <GlobalKillSwitch runningGoalsCount={runningGoalsCount} />
          )}
        </div>
      </div>
    )
  }

  // RULE 2: OFFLINE state
  if (uiState.status === 'OFFLINE') {
    return (
      <div className="px-4 py-3 border-b bg-red-50 border-red-200 flex items-center justify-between gap-2">
        {/* RULE 6: Visual continuity - offline banner anchor */}
        <div className="flex items-center gap-2">
          <AlertCircle className="h-5 w-5 text-red-600" />
          <div>
            <p className="text-sm font-medium text-red-900">{uiState.message}</p>
            <p className="text-xs text-red-700 mt-0.5">Connection lost. We'll retry automatically.</p>
          </div>
        </div>
        <div className="flex gap-2">
          {uiState.primaryCta.action === 'RETRY_STREAM' && (
            <Button variant="outline" size="sm" className="border-red-300 text-red-700 hover:bg-red-100" onClick={() => onRetryStream(uiState.primaryCta.payload as any)}>
              {uiState.primaryCta.label}
            </Button>
          )}
          {uiState.secondaryCta?.action === 'STOP' && (
            <Button variant="outline" size="sm" className="border-red-300 text-red-700 hover:bg-red-100" onClick={onStop}>
              {uiState.secondaryCta.label}
            </Button>
          )}
        </div>
      </div>
    )
  }

  // RULE 2: RECOVERING state
  if (uiState.status === 'RECOVERING') {
    return (
      <div className="px-4 py-3 border-b bg-amber-50 border-amber-200">
        {/* RULE 6: Visual continuity - recovery banner anchor */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-2">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-900">{uiState.message}</p>
              <p className="text-xs text-amber-700 mt-1">This is taking longer than expected. Choose an action:</p>
            </div>
          </div>
        </div>
        {uiState.recoveryOptions && (
          <div className="flex gap-2 mt-3">
            {uiState.recoveryOptions.map((option, idx) => (
              <Button
                key={idx}
                variant={option.action === 'RETRY_STREAM' ? 'default' : 'outline'}
                size="sm"
                className={option.action === 'RETRY_STREAM' ? 'bg-amber-600 hover:bg-amber-700' : 'border-amber-300 text-amber-700 hover:bg-amber-100'}
                onClick={() => {
                  if (option.action === 'RETRY_STREAM') {
                    onRetryStream(option.payload as any)
                  } else if (option.action === 'STOP') {
                    onStop()
                  } else if (option.action === 'REPORT' && onExportTrace) {
                    const p = option.payload as { goalId?: string; runId?: string }
                    onExportTrace(p.goalId || '', p.runId)
                  }
                }}
              >
                {option.label}
              </Button>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (uiState.status === 'NEEDS_YOU') {
    const explanation = getHumanExplanation(uiState.reason)
    const isPairBrowser = uiState.reason === 'pair_browser'
    const isUpgrade = uiState.reason === 'CONFIRMATION' || (uiState.primaryCta.payload as { openPricing?: boolean })?.openPricing === true
    const isBillingUnavailable = uiState.reason === 'BILLING_UNAVAILABLE'
    
    // RULE 5: Use blocked guidance structure
    const blockedGuidance = {
      whatHappened: uiState.why || explanation.why || 'This step requires your input to continue.',
      whatYouNeedToDo: explanation.whatToDo || uiState.instructions[0] || 'Complete the step, then click Continue.',
      whatHappensAfter: uiState.waitTime || 'I\'ll continue automatically once you\'re done. The process will resume seamlessly.',
    }
    
    return (
      <div className="px-4 py-3 border-b bg-amber-50 border-amber-200">
        {/* RULE 5: BLOCKED IS A STATE - Show What happened/What you need/What happens after */}
        {/* RULE 6: Visual continuity - action card anchor */}
        <div className="space-y-3">
          <div>
            <p className="text-sm font-semibold text-amber-900 mb-1">What happened:</p>
            <p className="text-sm text-amber-800">{blockedGuidance.whatHappened.replace(/blocked|needs you/gi, 'needs your attention')}</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-amber-900 mb-1">What you need to do:</p>
            <p className="text-sm text-amber-800">{blockedGuidance.whatYouNeedToDo}</p>
          </div>
          <div>
            <p className="text-sm font-semibold text-amber-900 mb-1">What happens after:</p>
            <p className="text-sm text-amber-800">{blockedGuidance.whatHappensAfter.replace(/automatically|continue/gi, 'we\'ll continue protecting')}</p>
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex gap-2">
            {isBillingUnavailable ? (
              <>
                <Button size="sm" onClick={() => { const p = uiState.primaryCta.payload as { runId: string; goalId: string }; if (p) onContinue(p) }}>
                  {uiState.primaryCta.label}
                </Button>
                {uiState.secondaryCta && (
                  <Button variant="outline" size="sm" onClick={() => onDismissUpgrade?.() ?? onEditRequest()}>
                    {uiState.secondaryCta.label}
                  </Button>
                )}
              </>
            ) : isPairBrowser ? (
              <div className="flex flex-col gap-1">
                <Button
                  size="sm"
                  className="self-start"
                  onClick={() => {
                    if (onOpenSettingsBrowser) onOpenSettingsBrowser()
                    else if (typeof window !== 'undefined') window.location.href = '/settings'
                  }}
                >
                  {explanation.cta}
                </Button>
                <p className="text-xs text-amber-700">Pairing takes ~15 seconds.</p>
              </div>
            ) : isUpgrade ? (
              <>
                <Button
                  size="sm"
                  onClick={() => {
                    if (onUpgrade) onUpgrade()
                    else if (typeof window !== 'undefined') window.location.href = '/pricing'
                  }}
                >
                  {uiState.primaryCta.label}
                </Button>
                {uiState.secondaryCta && (
                  <Button variant="outline" size="sm" onClick={() => onDismissUpgrade?.() ?? onEditRequest()}>
                    {uiState.secondaryCta.label}
                  </Button>
                )}
              </>
            ) : (
            <>
              <Button
                size="sm"
                onClick={() => {
                  const p = uiState.primaryCta.payload as { runId: string; goalId: string; taskId?: string }
                  if (p) onContinue(p)
                }}
              >
                {explanation.cta}
              </Button>
              {uiState.secondaryCta?.action === 'STOP' && (
                <Button variant="outline" size="sm" onClick={onStop}>{uiState.secondaryCta.label}</Button>
              )}
            </>
          )}
          </div>
        </div>
        
        {/* PHASE 5: Retry Policy Visibility */}
        {uiState.runId && <RetryInfoFetcher runId={uiState.runId} />}
      </div>
    )
  }

  // RULE 2: VERIFYING state
  if (uiState.status === 'VERIFYING') {
    return (
      <div className="px-4 py-2 border-b bg-blue-50 flex items-center gap-2">
        {/* RULE 6: Visual continuity - proof indicator anchor */}
        <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
        <span className="text-sm text-blue-700">{uiState.message}</span>
      </div>
    )
  }

  if (uiState.status === 'CLARIFY_INTENT') {
    return (
      <div className="px-4 py-3 border-b bg-amber-50 border-amber-200">
        <ClarifyIntentPanel
          alignment={uiState.planMismatch.alignment as any}
          intentText={uiState.planMismatch.intentText}
          options={uiState.planMismatch.options as ClarificationOptionDisplay[]}
          onSelectIntent={async (intentText) => {
            const opt = uiState.planMismatch.options.find((o) => o.intentText === intentText)
            const override = opt
              ? { id: opt.id, intentText: opt.intentText, title: opt.title ?? opt.label ?? intentText.slice(0, 50) }
              : { id: 'replan', intentText, title: intentText.slice(0, 50) }
            await onClarify({
              goalId: uiState.planMismatch.goalId,
              runId: uiState.planMismatch.runId,
              override,
            })
          }}
        />
        <Button variant="ghost" size="sm" className="mt-2 text-xs" onClick={onEditRequest}>
          Edit request
        </Button>
      </div>
    )
  }

  if (uiState.status === 'COMPLETED') {
    const snap = uiState.terminalSnapshot
    const hasProof = (snap?.proofAnchorCount ?? 0) > 0 && snap?.goalId && snap?.runId
    const receiptSummary = uiState.receiptRecovery?.receiptSummary ?? snap?.receiptSummary ?? uiState.message
    const proofStrip = (uiState.receiptRecovery?.proofAnchors?.length ?? snap?.proofAnchors?.length ?? 0) > 0
      ? (uiState.receiptRecovery?.proofAnchors ?? snap?.proofAnchors ?? [])
      : []
    return (
      <div className="px-4 py-2 border-b bg-green-50 border-green-200 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
            <span className="text-sm text-green-800">{receiptSummary}</span>
            {snap?.verificationInstructions && (
              <span className="text-xs text-green-700">— {snap.verificationInstructions}</span>
            )}
          </div>
          <div className="flex gap-2 shrink-0">
            {hasProof && onShowProof && (
              <Button variant="outline" size="sm" className="border-green-300 text-green-800" onClick={() => onShowProof(snap!.goalId, snap!.runId)}>
                View proof
              </Button>
            )}
            {onShare && snap?.goalId && snap?.runId && (
              <Button variant="ghost" size="sm" className="text-green-800" onClick={() => onShare({ goalId: snap.goalId!, runId: snap.runId!, goalTitle: uiState.message })}>
                Share
              </Button>
            )}
          </div>
        </div>
        {proofStrip.length > 0 && (
          <div className="flex flex-wrap gap-1 text-xs text-green-700">
            {proofStrip.map((p, i) => (
              <span key={i} className="rounded bg-green-100 px-1.5 py-0.5">{p.type}</span>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (uiState.status === 'ERROR') {
    const recoverySteps = uiState.recoverySteps?.length ? uiState.recoverySteps : [uiState.message]
    const primaryLabel = uiState.primaryCta?.label || 'Retry'
    return (
      <div className="px-4 py-3 border-b bg-red-50 border-red-200">
        <div className="flex items-center gap-2 mb-2">
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          <span className="text-sm text-red-800">{uiState.message}</span>
        </div>
        {recoverySteps.length > 0 && (
          <ul className="text-xs text-red-700 list-disc list-inside mb-2" data-testid="error-recovery-steps">
            {recoverySteps.slice(0, 3).map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        )}
        <div className="flex gap-2 flex-wrap">
          {uiState.primaryCta?.action === 'RETRY_STREAM' && (
            <Button size="sm" variant="default" onClick={() => onRetryStream(uiState.primaryCta!.payload as { goalId?: string; runId?: string })} data-testid="error-primary-cta">
              {primaryLabel}
            </Button>
          )}
          {uiState.secondaryCta?.label === 'Export trace' && (uiState.goalId || (uiState.secondaryCta.payload as any)?.goalId) && (
            <Button
              size="sm"
              variant="outline"
              data-testid="export-trace-cta"
              onClick={() => {
                const goalId = uiState.goalId ?? (uiState.secondaryCta!.payload as any)?.goalId
                if (onExportTrace && goalId) {
                  onExportTrace(goalId, uiState.runId ?? (uiState.secondaryCta!.payload as any)?.runId)
                } else if (goalId && typeof window !== 'undefined') {
                  window.open(`/goals/${goalId}/trace`, '_blank')
                }
              }}
            >
              {uiState.secondaryCta.label}
            </Button>
          )}
        </div>
      </div>
    )
  }

  return null
}
