/**
 * StateShell: Consistent layout skeleton that ensures no null branches.
 * All UI states render inside this shell to guarantee rendering invariants.
 * 
 * Structure:
 * - fixed container
 * - top banner area
 * - body area
 * - action area
 * - debug area (dev only)
 */

'use client'

import React from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Loader2, AlertCircle, CheckCircle2, Clock } from 'lucide-react'
import type { UIModel } from '@/lib/executeos/ui-model'
import { ApprovalPanel } from './approval-panel'
import { ClarifyIntentPanel } from './clarify-intent-panel'
import { NeedsYouPanel } from './needs-you-panel'
import { IntentReceiptPreviewCard } from './intent-receipt-preview-card'
import { cn } from '@/lib/utils/cn'

export interface StateShellProps {
  uiModel: UIModel
  onApprove: (payload: { intentEnvelope: unknown; goalId?: string; runId?: string }) => Promise<void>
  onContinue: (payload: { runId: string; goalId: string; taskId?: string }) => Promise<void>
  onClarify: (payload: { goalId: string; runId: string; override: { id: string; intentText: string; title?: string } }) => Promise<void>
  onStop: () => void
  onRetryStream: (payload: { goalId?: string; runId?: string }) => void
  onEditRequest: () => void
  onShowProof?: (goalId?: string, runId?: string) => void
  onShare?: (payload: { goalId: string; runId: string; goalTitle?: string }) => void
  onExportTrace?: (goalId: string, runId?: string | null) => void | Promise<void>
  onOpenSettingsBrowser?: () => void
  onUpgrade?: () => void
  onDismissUpgrade?: () => void
  showDebug?: boolean
  /** Stream status banner (from watchdog) */
  streamStatus?: 'connected' | 'reconnecting' | 'offline' | ''
  /** Show "Still connecting" banner */
  showStillConnecting?: boolean
  /** Export black box (dev only) */
  onExportBlackBox?: () => void
}

export function StateShell({
  uiModel,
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
  showDebug = false,
  streamStatus,
  showStillConnecting = false,
  onExportBlackBox,
}: StateShellProps) {
  // Never return null - always render the shell
  const { status } = uiModel

  // Render status-specific content
  const renderBody = () => {
    switch (status) {
      case 'IDLE':
        // IDLE renders empty but maintains DOM structure
        return null

      case 'PLANNING':
        return (
          <div className="px-4 py-4 space-y-3">
            {/* Progress indicator */}
            {uiModel.progress !== undefined && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Planning</span>
                  <span>{Math.round(uiModel.progress * 100)}%</span>
                </div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${uiModel.progress * 100}%` }}
                  />
                </div>
              </div>
            )}
            
            {/* Receipt preview card (PHASE 1) */}
            {uiModel.receiptPreview && (
              <IntentReceiptPreviewCard
                receipt={uiModel.receiptPreview}
                timeExpectation={uiModel.receiptPreview.timeExpectation}
              />
            )}
            
            {/* Fallback loading state */}
            {!uiModel.receiptPreview && (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                <span>{uiModel.subtitle || uiModel.title}</span>
              </div>
            )}
          </div>
        )

      case 'APPROVAL_REQUIRED':
        const approvalPayload = uiModel.primaryAction.payload as { intentEnvelope?: unknown; goalId?: string; runId?: string } | undefined
        return (
          <ApprovalPanel
            message={uiModel.message}
            planPreview={uiModel.planPreview as string | { steps?: string[] } | null | undefined}
            intentEnvelope={approvalPayload?.intentEnvelope ?? uiModel.intentEnvelope}
            goalId={approvalPayload?.goalId}
            runId={approvalPayload?.runId}
            onApprove={(p) => onApprove(p)}
            onEditRequest={onEditRequest}
            approveLabel={uiModel.primaryAction.label}
            editLabel={uiModel.secondaryAction?.label ?? 'Edit request'}
          />
        )

      case 'CLARIFY_INTENT':
        return uiModel.planMismatch ? (
          <ClarifyIntentPanel
            alignment={uiModel.planMismatch.alignment as import('@/lib/executeos/task-alignment').TaskAlignmentResult}
            intentText={uiModel.planMismatch.intentText}
            onSelectIntent={(intentText: string) => {
              const opt = uiModel.planMismatch!.options?.find((o) => o.intentText === intentText) ?? uiModel.planMismatch!.options?.[0]
              void onClarify({
                goalId: uiModel.planMismatch!.goalId,
                runId: uiModel.planMismatch!.runId,
                override: { id: opt?.id ?? '', intentText, title: opt?.title ?? opt?.label },
              })
            }}
            options={uiModel.planMismatch.options.map((o) => ({ id: o.id, label: o.label ?? o.title ?? o.id, intentText: o.intentText }))}
          />
        ) : null

      case 'EXECUTING':
        return (
          <div className="px-4 py-4 space-y-3">
            {/* Progress indicator */}
            {uiModel.progress !== undefined && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Executing</span>
                  <span>{Math.round(uiModel.progress * 100)}%</span>
                </div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${uiModel.progress * 100}%` }}
                  />
                </div>
              </div>
            )}
            
            {/* Execution status */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                <span className="text-sm text-slate-600">{uiModel.subtitle || uiModel.title}</span>
              </div>
              <div className="flex gap-2">
                {uiModel.primaryAction.action === 'RETRY_STREAM' && (
                  <Button variant="outline" size="sm" onClick={() => onRetryStream(uiModel.primaryAction.payload as any)}>
                    {uiModel.primaryAction.label}
                  </Button>
                )}
                {uiModel.secondaryAction?.action === 'STOP' && (
                  <Button variant="outline" size="sm" onClick={onStop}>
                    {uiModel.secondaryAction.label}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )

      case 'VERIFYING':
        return (
          <div className="px-4 py-4 space-y-3">
            {/* Progress indicator */}
            {uiModel.progress !== undefined && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Verifying</span>
                  <span>{Math.round(uiModel.progress * 100)}%</span>
                </div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-600 transition-all duration-300"
                    style={{ width: `${uiModel.progress * 100}%` }}
                  />
                </div>
              </div>
            )}
            
            {/* Verification status */}
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <span className="text-sm text-slate-600">{uiModel.subtitle || uiModel.title}</span>
            </div>
          </div>
        )

      case 'NEEDS_YOU':
        return (
          <NeedsYouPanel
            reason={uiModel.reason ?? 'other'}
            instructions={uiModel.instructions ?? []}
            runId={uiModel.runId ?? ''}
            goalId={uiModel.goalId ?? ''}
            taskId={uiModel.taskId}
            onResume={async () => {
              await onContinue({
                runId: uiModel.runId ?? '',
                goalId: uiModel.goalId ?? '',
                taskId: uiModel.taskId,
              })
            }}
          />
        )

      case 'COMPLETED':
        return (
          <div className="px-4 py-4 space-y-3">
            {/* Progress indicator - shows 100% */}
            {uiModel.progress !== undefined && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Completed</span>
                  <span>{Math.round(uiModel.progress * 100)}%</span>
                </div>
                <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-green-600 transition-all duration-300"
                    style={{ width: `${uiModel.progress * 100}%` }}
                  />
                </div>
              </div>
            )}
            
            {/* Completion status */}
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <span className="text-sm text-green-800">{uiModel.subtitle || uiModel.message}</span>
            </div>
          </div>
        )

      case 'ERROR':
        return (
          <div className="px-4 py-2 border-b bg-red-50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-red-600" />
              <span className="text-sm text-red-800">{uiModel.subtitle || uiModel.message}</span>
            </div>
            <div className="flex gap-2">
              {uiModel.primaryAction.action !== 'NONE' && (
                <Button variant="outline" size="sm" onClick={() => handleAction(uiModel.primaryAction)}>
                  {uiModel.primaryAction.label}
                </Button>
              )}
              {uiModel.secondaryAction && uiModel.secondaryAction.action !== 'NONE' && (
                <Button variant="outline" size="sm" onClick={() => handleAction(uiModel.secondaryAction!)}>
                  {uiModel.secondaryAction.label}
                </Button>
              )}
            </div>
          </div>
        )

      case 'OFFLINE':
      case 'RECOVERING':
        return (
          <div className="px-4 py-2 border-b bg-amber-50 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-600" />
              <span className="text-sm text-amber-800">{uiModel.subtitle || uiModel.message}</span>
            </div>
            <div className="flex gap-2">
              {uiModel.primaryAction.action !== 'NONE' && (
                <Button variant="outline" size="sm" onClick={() => handleAction(uiModel.primaryAction)}>
                  {uiModel.primaryAction.label}
                </Button>
              )}
              {uiModel.secondaryAction && uiModel.secondaryAction.action !== 'NONE' && (
                <Button variant="outline" size="sm" onClick={() => handleAction(uiModel.secondaryAction!)}>
                  {uiModel.secondaryAction.label}
                </Button>
              )}
            </div>
          </div>
        )

      default: {
        // Fallback for any unhandled status
        const fallbackTitle = (uiModel as { title?: string }).title ?? 'Status'
        return (
          <div className="px-4 py-2 border-b bg-slate-50">
            <span className="text-sm text-slate-600">{fallbackTitle}</span>
          </div>
        )
      }
    }
  }

  const handleAction = (action: typeof uiModel.primaryAction) => {
    switch (action.action) {
      case 'RETRY_STREAM':
        onRetryStream(action.payload as any)
        break
      case 'STOP':
        onStop()
        break
      case 'APPROVE':
        onApprove(action.payload as any)
        break
      case 'CONTINUE':
        onContinue(action.payload as any)
        break
      case 'CLARIFY':
        onClarify(action.payload as any)
        break
      case 'EDIT_REQUEST':
        onEditRequest()
        break
      case 'REPORT':
        // TODO: Implement report action
        break
      case 'NONE':
        // No action
        break
    }
  }

  return (
    <div className="state-shell" data-status={status} data-anchor={uiModel.anchor}>
      {/* Stream status banner */}
      {streamStatus && (
        <div className={cn(
          "px-4 py-1.5 border-b flex items-center justify-between gap-2",
          streamStatus === 'offline' ? 'bg-red-50 border-red-200' : 
          streamStatus === 'reconnecting' ? 'bg-amber-50 border-amber-200' : 
          'bg-slate-50 border-slate-200'
        )}>
          <span className={cn(
            "text-xs",
            streamStatus === 'offline' ? 'text-red-700 font-medium' : 
            streamStatus === 'reconnecting' ? 'text-amber-700' : 
            'text-slate-600'
          )}>
            {streamStatus === 'connected' ? 'Stream: Connected' : streamStatus === 'reconnecting' ? 'Reconnecting…' : 'Stream: Offline'}
          </span>
          {(streamStatus === 'offline' || streamStatus === 'reconnecting') && (
            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={() => onRetryStream({})}>
              Retry
            </Button>
          )}
        </div>
      )}

      {/* Still connecting banner */}
      {showStillConnecting && (
        <div className="px-4 py-2 border-b bg-amber-50 flex items-center justify-between gap-2">
          <span className="text-sm text-amber-800">Still connecting… Retry stream.</span>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            onClick={() => onRetryStream({})}
          >
            Retry
          </Button>
        </div>
      )}

      {/* Top banner area */}
      {status !== 'IDLE' && (
        <div className={cn(
          "border-b",
          status === 'OFFLINE' || status === 'RECOVERING' ? 'bg-amber-50' :
          status === 'ERROR' ? 'bg-red-50' :
          status === 'COMPLETED' ? 'bg-green-50' :
          'bg-white'
        )}>
          {renderBody()}
        </div>
      )}

      {/* Debug area (dev only) */}
      {showDebug && (
        <div className="px-4 py-2 border-b bg-slate-200 text-xs font-mono">
          <div className="flex items-center justify-between mb-1">
            <div className="font-semibold">Debug:</div>
            {onExportBlackBox && (
              <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={onExportBlackBox}>
                Export Black Box
              </Button>
            )}
          </div>
          {uiModel.debug && (
            <pre className="whitespace-pre-wrap break-all bg-slate-100 p-1 rounded mt-1">
              {JSON.stringify(uiModel.debug, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}
