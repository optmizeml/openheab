'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'
import { Share2, Copy, Check } from 'lucide-react'

export type RunReceiptTerminal = 'COMPLETE_WITH_PROOF' | 'NEEDS_VERIFICATION' | 'NEEDS_YOU' | 'FAILED'

export interface ResponsibilityConfirmationBlock {
  handled: boolean
  headline: string
  confirmation: string
  proofSection: string
  nextStep: string
  summaryShort: string
}

export type RunReceiptProps = {
  goalTitle?: string | null
  terminal: RunReceiptTerminal
  startedAt?: string | null
  finishedAt?: string | null
  currentStrategy?: string | null
  proofAnchorCount?: number | null
  sideEffectCount?: number | null
  runId: string
  goalId?: string | null
  verificationInstructions?: string | null
  needsYouInstruction?: string | null
  /** When set, replaces default completion block with responsibility confirmation (Handled ✔ / confirmation / proof / next step). */
  responsibilityConfirmation?: ResponsibilityConfirmationBlock | null
}

export const RUN_RECEIPT_STATUS_LABELS: Record<RunReceiptTerminal, string> = {
  COMPLETE_WITH_PROOF: 'Handled. Proof attached.',
  NEEDS_VERIFICATION: 'Done. Verify these results.',
  NEEDS_YOU: 'Waiting on you. One step to continue.',
  FAILED: 'Could not complete. See details below.',
}

export function getTerminalStatusLabel(terminal: RunReceiptTerminal): string {
  return RUN_RECEIPT_STATUS_LABELS[terminal]
}

const STATUS_LABELS = RUN_RECEIPT_STATUS_LABELS

const SUBTITLE_LABELS: Record<RunReceiptTerminal, string> = {
  COMPLETE_WITH_PROOF: 'Responsibility Record. Verification attached.',
  NEEDS_VERIFICATION: 'Responsibility Record. Verification required.',
  NEEDS_YOU: 'Responsibility Record. Action required to continue.',
  FAILED: 'Responsibility Record. Review details below.',
}

const NEEDS_YOU_FRIENDLY_FALLBACK = 'Open the app and press Continue, then confirm the final step.'

function isTechnicalInstruction(text: string): boolean {
  const lower = text.toLowerCase()
  return (
    lower.includes('timeout') ||
    lower.includes('exceeded') ||
    lower.includes('safe runtime') ||
    (lower.includes('runtime') && lower.includes('limit')) ||
    lower.includes('step_stall') ||
    lower.includes('strategy_timeout') ||
    lower.includes('stall')
  )
}

function formatTs(iso: string): string {
  try {
    const d = new Date(iso)
    if (isNaN(d.getTime())) return ''
    return d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return ''
  }
}

export function RunReceipt({
  goalTitle,
  terminal,
  startedAt,
  finishedAt,
  currentStrategy,
  proofAnchorCount,
  sideEffectCount,
  runId,
  goalId,
  verificationInstructions,
  needsYouInstruction,
  responsibilityConfirmation,
}: RunReceiptProps) {
  const [copied, setCopied] = useState<'run' | 'receipt' | 'story' | null>(null)
  const [storyId, setStoryId] = useState<string | null>(null)
  const [storyUrl, setStoryUrl] = useState<string | null>(null)
  const conf = responsibilityConfirmation ?? null
  
  // PHASE 4: Fetch story ID and incident page for completed runs
  useEffect(() => {
    if (terminal === 'COMPLETE_WITH_PROOF' && runId) {
      // Fetch proof story
      fetch(`/api/proof/story?runId=${runId}`)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data?.story?.id) {
            setStoryId(data.story.id)
          }
        })
        .catch(() => {})
      
      // Fetch incident page (preferred for sharing - PHASE 1)
      fetch(`/api/distribution/incident/by-run/${runId}`)
        .then(res => res.ok ? res.json() : null)
        .then(data => {
          if (data?.incident?.publicToken) {
            // Use incident page URL for sharing
            setStoryUrl(`${window.location.origin}/prevented/${data.incident.publicToken}`)
          } else if (storyId) {
            // Fallback to proof story
            setStoryUrl(`${window.location.origin}/story/${storyId}`)
          }
        })
        .catch(() => {
          // Fallback to proof story if incident fetch fails
          if (storyId) {
            setStoryUrl(`${window.location.origin}/story/${storyId}`)
          }
        })
    }
  }, [terminal, runId, storyId])
  
  const handleShareStory = async () => {
    if (!storyId) return
    
    // Make story link-visible if needed
    try {
      const res = await fetch('/api/proof/story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ storyId, visibility: 'link' }),
      })
      if (!res.ok) throw new Error('Failed to make story shareable')
    } catch (error) {
      console.error('Failed to update visibility:', error)
      return
    }
    
    const url = storyUrl || `${window.location.origin}/story/${storyId}`
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: goalTitle || 'Proof Story',
          text: 'Check out what ExecutionOS handled for me',
          url,
        })
      } catch {
        // Fall back to copy
        handleCopyStoryLink()
      }
    } else {
      handleCopyStoryLink()
    }
  }
  
  const handleCopyStoryLink = async () => {
    if (!storyId) return
    
    const url = storyUrl || `${window.location.origin}/story/${storyId}`
    try {
      await navigator.clipboard.writeText(url)
      setCopied('story')
      setTimeout(() => setCopied(null), 2000)
    } catch {
      // ignore
    }
  }

  const handleCopyRunId = async () => {
    try {
      await navigator.clipboard.writeText(runId)
      setCopied('run')
      setTimeout(() => setCopied(null), 2000)
    } catch {
      // ignore
    }
  }

  const receiptText = [
    `Status: ${STATUS_LABELS[terminal]}`,
    goalTitle ? `Goal: ${goalTitle}` : null,
    `Run: ${runId}`,
    proofAnchorCount != null ? `Proof: ${proofAnchorCount} anchors` : null,
    sideEffectCount != null ? `Side effects: ${sideEffectCount}` : null,
  ].filter(Boolean).join('\n')

  const handleCopyReceipt = async () => {
    try {
      await navigator.clipboard.writeText(receiptText)
      setCopied('receipt')
      setTimeout(() => setCopied(null), 2000)
    } catch {
      // ignore
    }
  }

  const statusLabel = STATUS_LABELS[terminal]
  const subtitleLabel = SUBTITLE_LABELS[terminal]
  const hasStarted = startedAt != null && startedAt !== ''
  const hasFinished = finishedAt != null && finishedAt !== ''
  const startedStr = hasStarted ? formatTs(startedAt) : null
  const finishedStr = hasFinished ? formatTs(finishedAt) : null
  const displayNeedsYou =
    terminal === 'NEEDS_YOU'
      ? (needsYouInstruction != null && needsYouInstruction !== '' && !isTechnicalInstruction(needsYouInstruction)
          ? needsYouInstruction
          : NEEDS_YOU_FRIENDLY_FALLBACK)
      : null

  const showConfirmationBlock = conf != null
  const showLegacyCompletion = !showConfirmationBlock && terminal === 'COMPLETE_WITH_PROOF'

  return (
    <div
      className={cn(
        'rounded-lg border border-slate-200 bg-slate-50/90 text-slate-800',
        'px-4 py-3 text-[13px] space-y-2'
      )}
      data-testid="run-receipt"
    >
      {showConfirmationBlock && (
        <div className="space-y-1.5 pb-2 border-b border-slate-200">
          {conf.handled && <div className="font-semibold text-green-700">{conf.headline}</div>}
          {!conf.handled && <div className="font-semibold text-amber-700">{conf.headline}</div>}
          <div className="text-slate-700 leading-relaxed">{conf.confirmation}</div>
          <div className="text-slate-600"><span className="text-slate-500">Proof:</span> {conf.proofSection}</div>
          <div className="text-slate-600"><span className="text-slate-500">Next step:</span> {conf.nextStep}</div>
        </div>
      )}
      {showLegacyCompletion && (
        <div className="space-y-1.5 pb-2 border-b border-slate-200">
          <div className="font-semibold text-green-700">Protected ✔</div>
          <div className="text-slate-600"><span className="text-slate-500">What changed:</span> {statusLabel.replace(/Done|Handled/gi, 'Protected')}</div>
          <div className="text-slate-600"><span className="text-slate-500">How confirmed:</span> {proofAnchorCount != null ? `${proofAnchorCount} verification point${proofAnchorCount !== 1 ? 's' : ''}` : '—'}</div>
          <div className="text-slate-600"><span className="text-slate-500">Why safe:</span> {verificationInstructions ?? "Your accounts are protected."}</div>
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="font-semibold">{statusLabel}</span>
          <span className="text-xs text-slate-500 font-normal">{subtitleLabel}</span>
        </div>
        <div className="flex items-center gap-2">
          {/* PHASE 4: Share story link for completed runs */}
          {terminal === 'COMPLETE_WITH_PROOF' && storyId && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={handleShareStory}
            >
              <Share2 className="h-3 w-3 mr-1" />
              {copied === 'story' ? 'Copied!' : 'Share proof'}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-slate-600"
            onClick={handleCopyRunId}
          >
            {copied === 'run' ? 'Copied' : 'Copy Run ID'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-slate-600"
            onClick={handleCopyReceipt}
          >
            {copied === 'receipt' ? 'Copied' : 'Copy Receipt'}
          </Button>
        </div>
      </div>

      {goalTitle != null && goalTitle !== '' && (
        <div className="text-slate-600">
          <span className="text-slate-500">Goal:</span> {goalTitle}
        </div>
      )}

      {(hasStarted || hasFinished) && (
        <div className="text-slate-600 space-y-0.5">
          {hasStarted && (
            <div><span className="text-slate-500">Started:</span> {startedStr}</div>
          )}
          {hasFinished && (
            <div><span className="text-slate-500">Finished:</span> {finishedStr}</div>
          )}
        </div>
      )}

      {currentStrategy != null && currentStrategy !== '' && (
        <div className="text-slate-600">
          <span className="text-slate-500">Strategy:</span> {currentStrategy}
        </div>
      )}

      <div className="text-slate-600">
        <span className="text-slate-500">Proof anchors:</span> {proofAnchorCount != null ? proofAnchorCount : '—'}
      </div>

      <div className="text-slate-600">
        <span className="text-slate-500">Side effects:</span> {sideEffectCount != null ? sideEffectCount : '—'}
      </div>

      {terminal === 'NEEDS_VERIFICATION' && verificationInstructions != null && verificationInstructions !== '' && (
        <div className="pt-1 border-t border-slate-200 text-slate-700">
          <span className="text-slate-500">Verify:</span> {verificationInstructions}
        </div>
      )}

      {terminal === 'NEEDS_YOU' && displayNeedsYou && (
        <div className="pt-1 border-t border-slate-200 text-slate-700">
          <span className="text-slate-500">Next:</span> {displayNeedsYou}
        </div>
      )}
    </div>
  )
}
