/**
 * Intent Receipt Preview Card: Immediate local preview shown before backend responds.
 * 
 * Shows within 300ms of submit to make ExecutionOS feel instant.
 */

'use client'

import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Loader2, AlertCircle, CheckCircle2, Clock } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import type { IntentReceipt } from '@/lib/executeos/ui-model'

export interface IntentReceiptPreviewCardProps {
  receipt: NonNullable<IntentReceipt['preview']>
  /** Time expectation display */
  timeExpectation?: 'quick' | 'moment' | 'minute'
}

export function IntentReceiptPreviewCard({ receipt, timeExpectation }: IntentReceiptPreviewCardProps) {
  const timeLabel = timeExpectation === 'quick' 
    ? 'Quick (<5s)'
    : timeExpectation === 'moment'
    ? 'A moment (5–30s)'
    : timeExpectation === 'minute'
    ? 'Up to a minute (>30s)'
    : 'A moment'

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardContent className="p-4 space-y-3">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              <span className="text-sm font-medium text-slate-900">Initial plan</span>
              {receipt.isPreview && (
                <span className="text-xs text-slate-500 italic">(updates as we learn more)</span>
              )}
            </div>
          </div>
          {timeExpectation && (
            <div className="flex items-center gap-1 text-xs text-slate-500">
              <Clock className="h-3 w-3" />
              <span>{timeLabel}</span>
            </div>
          )}
        </div>

        {/* Requested */}
        <div>
          <div className="text-xs font-medium text-slate-500 mb-1">Requested:</div>
          <div className="text-sm text-slate-900">{receipt.requested}</div>
        </div>

        {/* Likely domain */}
        {receipt.likelyDomain && (
          <div>
            <div className="text-xs font-medium text-slate-500 mb-1">Likely domain:</div>
            <div className="text-sm text-slate-700">{receipt.likelyDomain}</div>
          </div>
        )}

        {/* Preview steps */}
        {receipt.previewSteps.length > 0 && (
          <div>
            <div className="text-xs font-medium text-slate-500 mb-1">What we'll do next:</div>
            <ul className="space-y-1">
              {receipt.previewSteps.map((step, i) => (
                <li key={i} className="text-sm text-slate-700 flex items-start gap-2">
                  <span className="text-indigo-600 mt-0.5">•</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Expected verification */}
        <div>
          <div className="text-xs font-medium text-slate-500 mb-1">How we'll confirm:</div>
          <div className="text-sm text-slate-700 flex items-start gap-2">
            <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
            <span>{receipt.expectedVerification}</span>
          </div>
        </div>

        {/* Early blocker messages (PHASE 3) */}
        {(receipt.requiresLogin || receipt.requiresApproval || receipt.highRiskDomain) && (
          <div className="pt-2 border-t border-slate-200 space-y-1.5">
            {receipt.requiresLogin && (
              <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 p-2 rounded">
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
                <span>You may need to sign in</span>
              </div>
            )}
            {receipt.requiresApproval && (
              <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 p-2 rounded">
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
                <span>We'll ask before committing changes</span>
              </div>
            )}
            {receipt.highRiskDomain && (
              <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 p-2 rounded">
                <AlertCircle className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
                <span>This site may require extra confirmation</span>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
