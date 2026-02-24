'use client'

/**
 * Approval panel: plan preview + Approve & Execute + Edit request.
 * Shown when UI state is APPROVAL_REQUIRED. Approve calls /api/execution/approve with stored envelope.
 */

import React from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export interface ApprovalPanelProps {
  message: string
  planPreview?: string | { steps?: string[] } | null
  intentEnvelope?: unknown
  goalId?: string
  runId?: string
  onApprove: (payload: { intentEnvelope: unknown; goalId?: string; runId?: string }) => void | Promise<void>
  onEditRequest: () => void
  approveLabel?: string
  editLabel?: string
}

export function ApprovalPanel({
  message,
  planPreview,
  intentEnvelope,
  goalId,
  runId,
  onApprove,
  onEditRequest,
  approveLabel = 'Approve & Execute',
  editLabel = 'Edit request',
}: ApprovalPanelProps) {
  const steps = typeof planPreview === 'object' && planPreview?.steps
    ? planPreview.steps
    : Array.isArray(planPreview)
      ? planPreview
      : typeof planPreview === 'string'
        ? [planPreview]
        : []

  return (
    <div className="px-4 py-3 border-b bg-amber-50 border-amber-200">
      <p className="text-sm font-medium text-amber-900 mb-2">{message}</p>
      {steps.length > 0 && (
        <Card className="mb-3 bg-amber-50/80 border-amber-200">
          <CardContent className="p-3">
            <p className="text-xs font-medium text-amber-800 mb-1">Plan</p>
            <ul className="text-xs text-amber-800 list-disc list-inside space-y-0.5">
              {steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          title="Approve and start execution"
          onClick={() => onApprove({ intentEnvelope: intentEnvelope ?? {}, goalId, runId })}
        >
          {approveLabel}
        </Button>
        <Button variant="outline" size="sm" title="Edit your request and send again" onClick={onEditRequest}>
          {editLabel}
        </Button>
      </div>
    </div>
  )
}
