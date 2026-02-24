/**
 * ExecutionOS v2.6 — Execution summary card. One-tap copy. Reference can be shared.
 */

'use client'

import { useState, useCallback } from 'react'
import { CopyBlock } from '@/components/public/CopyBlock'

export function ExecutionSummaryCard({
  whatChanged,
  systemsAlignedCount,
  stabilityScore,
  policyOutcome,
  clearingReferenceUrl,
}: {
  whatChanged: string
  systemsAlignedCount?: number
  stabilityScore?: number
  policyOutcome?: string
  clearingReferenceUrl: string
}) {
  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-4 space-y-3">
      <p className="text-sm font-medium text-slate-900">Summary</p>
      <p className="text-sm text-slate-700">{whatChanged}</p>
      <div className="text-xs text-slate-600 space-y-1">
        {systemsAlignedCount != null && <p>Systems aligned: {systemsAlignedCount}</p>}
        {stabilityScore != null && <p>Stability: {Math.round(stabilityScore * 100) / 100}</p>}
        {policyOutcome != null && <p>Policy: {policyOutcome}</p>}
      </div>
      <CopyBlock label="Reference" value={clearingReferenceUrl} compact />
      <p className="text-xs text-slate-500">Reference can be shared.</p>
    </div>
  )
}
