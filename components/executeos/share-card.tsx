/**
 * Share Card Component
 * 
 * PHASE 6: Viral proof loop - shareable card for proof pages
 */

'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Share2, Copy, CheckCircle2, Clock, Zap } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { WIDGET_CONTRACTS } from '@/lib/executeos/widget-contract'
import { logWidgetClick } from '@/lib/executeos/widget-click-log'

interface ShareCardProps {
  receiptId: string
  task: string
  outcome: string
  timeSaved: number // minutes
  actionsCompleted: number
  publicUrl?: string
  goalId?: string | null
  onShare?: () => void
}

export function ShareCard({
  receiptId,
  task,
  outcome,
  timeSaved,
  actionsCompleted,
  publicUrl,
  goalId,
  onShare,
}: ShareCardProps) {
  const [copied, setCopied] = useState(false)
  const contract = WIDGET_CONTRACTS.share

  const shareUrl = publicUrl || (typeof window !== 'undefined' ? `${window.location.origin}/proof/${receiptId}` : '')

  const handleCopy = async () => {
    await navigator.clipboard.writeText(shareUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleShare = async () => {
    const clientActionId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `share_${Date.now()}`
    logWidgetClick({
      widgetId: contract.widgetId,
      label: contract.label,
      clientActionId,
      threadId: goalId ?? null,
      goalId: goalId ?? null,
      runId: null,
      payload: { receiptId, publicUrl: shareUrl },
      resolvedContext: { goalId: goalId ?? undefined },
    })
    if (navigator.share) {
      try {
        await navigator.share({
          title: `I saved ${timeSaved} minutes with ExecuteOS`,
          text: `Check out what I automated: ${task}`,
          url: shareUrl,
        })
        onShare?.()
      } catch (error) {
        // User cancelled or share failed
        console.log('Share cancelled')
      }
    } else {
      // Fallback to copy
      handleCopy()
    }
  }

  return (
    <Card className="p-6 border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 to-purple-50">
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">Task Completed</h3>
            <p className="text-sm text-slate-600">{task}</p>
          </div>
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Done
          </Badge>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-4">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-indigo-600" />
            <div>
              <div className="text-2xl font-bold text-slate-900">{timeSaved}</div>
              <div className="text-xs text-slate-600">minutes saved</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-purple-600" />
            <div>
              <div className="text-2xl font-bold text-slate-900">{actionsCompleted}</div>
              <div className="text-xs text-slate-600">actions completed</div>
            </div>
          </div>
        </div>

        {/* Outcome */}
        <div className="p-3 bg-white rounded-lg border border-slate-200">
          <p className="text-sm text-slate-700">{outcome}</p>
        </div>

        {/* Share Actions */}
        <div className="flex gap-2">
          <Button
            onClick={handleShare}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700"
          >
            <Share2 className="h-4 w-4 mr-2" />
            Share
          </Button>
          <Button
            onClick={handleCopy}
            variant="outline"
            className="flex-1"
          >
            {copied ? (
              <>
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 mr-2" />
                Copy Link
              </>
            )}
          </Button>
        </div>

        {/* CTA */}
        <div className="text-center pt-2 border-t border-slate-200">
          <p className="text-xs text-slate-500 mb-2">
            Share this result to show what ExecuteOS can do
          </p>
          <a
            href={shareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-indigo-600 hover:text-indigo-700 font-medium"
          >
            View proof page →
          </a>
        </div>
      </div>
    </Card>
  )
}
