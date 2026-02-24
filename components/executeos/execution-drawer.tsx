'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { CheckCircle2, XCircle, Mail, Globe, MessageSquare, AlertCircle, CreditCard, Edit2 } from 'lucide-react'
import { useState, useEffect } from 'react'

interface ExecutionDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  content: any
  onAction: (action: string, data: any) => void
}

export function ExecutionDrawer({ open, onOpenChange, content, onAction }: ExecutionDrawerProps) {
  const { type, event, goalId } = content || {}
  
  // Initialize edited content from preview
  const previewContent = event?.data?.preview?.content || event?.data?.preview?.text || ''
  const [isEditing, setIsEditing] = useState(false)
  const [editedContent, setEditedContent] = useState(previewContent || '')
  const [isInvalidated, setIsInvalidated] = useState(event?.data?.invalidated || false)
  
  // Update edited content when preview changes
  useEffect(() => {
    if (previewContent && editedContent === '') {
      setEditedContent(previewContent)
    }
  }, [previewContent, editedContent])
  
  // Update invalidated state when event changes
  useEffect(() => {
    if (event?.data?.invalidated && !isInvalidated) {
      setIsInvalidated(true)
    }
  }, [event?.data?.invalidated, isInvalidated])

  if (!content) return null

  const renderContent = () => {
    switch (type) {
      case 'assisted_execute_ready':
        const preview = event.data?.preview || {}
        const riskLevel = event.data?.riskLevel || 'medium'
        const actionType = event.data?.actionType || 'action'
        
        // Show invalidated message if step is no longer valid
        if (isInvalidated) {
          return (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm text-slate-600 bg-slate-50 p-3 rounded">
                <AlertCircle className="h-4 w-4" />
                <span>This approval is no longer valid. The step may have been skipped or the goal status changed.</span>
              </div>
            </div>
          )
        }
        
        return (
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">I need your approval</h3>
              <p className="text-sm text-slate-600">{event.data?.description || event.message}</p>
            </div>
            
            {/* Preview/Edit Section */}
            {preview && (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm">Preview</CardTitle>
                  {preview.content || preview.text ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setIsEditing(!isEditing)}
                    >
                      <Edit2 className="h-4 w-4 mr-1" />
                      {isEditing ? 'Cancel' : 'Edit'}
                    </Button>
                  ) : null}
                </CardHeader>
                <CardContent>
                  {isEditing && (preview.content || preview.text) ? (
                    <Textarea
                      value={editedContent}
                      onChange={(e) => setEditedContent(e.target.value)}
                      className="min-h-[120px] text-sm"
                      placeholder="Edit the content..."
                    />
                  ) : (
                    <div className="space-y-2">
                      {preview.title && (
                        <p className="font-medium text-slate-900">{preview.title}</p>
                      )}
                      {(preview.content || preview.text) && (
                        <p className="text-sm text-slate-700 whitespace-pre-wrap">
                          {preview.content || preview.text}
                        </p>
                      )}
                      {preview.recipient && (
                        <p className="text-xs text-slate-500">To: {preview.recipient}</p>
                      )}
                      {preview.subject && (
                        <p className="text-xs text-slate-500">Subject: {preview.subject}</p>
                      )}
                      {Object.keys(preview).length > 0 && !preview.title && !preview.content && !preview.text && (
                        <pre className="text-xs bg-slate-50 p-3 rounded overflow-auto">
                          {JSON.stringify(preview, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Risk Level Indicator */}
            {riskLevel === 'high' && (
              <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 p-2 rounded">
                <AlertCircle className="h-4 w-4" />
                <span>High-risk action - please review carefully</span>
              </div>
            )}

            <div className="flex gap-2">
              <Button
                onClick={() => {
                  const editedDetails = isEditing && editedContent !== previewContent
                    ? { content: editedContent }
                    : null
                  onAction('approve', { 
                    goalId, 
                    stepId: event.data?.stepId,
                    editedDetails 
                  })
                  setIsEditing(false)
                }}
                className="flex-1"
              >
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Approve
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  onAction('deny', { goalId, stepId: event.data?.stepId })
                  setIsEditing(false)
                }}
                className="flex-1"
              >
                <XCircle className="h-4 w-4 mr-2" />
                Deny
              </Button>
            </div>
          </div>
        )

      case 'execution_paused':
      case 'integration_required':
        const connectIntegration = event.data?.connectorId ?? event.data?.requiredIntegration
        const connectLabel = event.data?.suggestedNextAction ?? (connectIntegration ? `Connect ${String(connectIntegration).charAt(0).toUpperCase() + String(connectIntegration).slice(1)}` : null)
        return (
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">I need your help</h3>
              <p className="text-sm text-slate-600">{event.data?.userActionRequired || event.message}</p>
            </div>

            {(connectIntegration || connectLabel) && (
              <Button
                onClick={() => onAction('connect', { integration: connectIntegration ?? connectLabel })}
                className="w-full"
              >
                {connectIntegration === 'google' && <Mail className="h-4 w-4 mr-2" />}
                {connectIntegration === 'gmail' && <Mail className="h-4 w-4 mr-2" />}
                {connectIntegration === 'slack' && <MessageSquare className="h-4 w-4 mr-2" />}
                {connectIntegration === 'calendly' && <Globe className="h-4 w-4 mr-2" />}
                {connectLabel ?? `Connect ${connectIntegration}`}
              </Button>
            )}

            {event.data?.action === 'approve_step' && (
              <Button
                onClick={() => onAction('approve', { goalId, stepId: event.data?.stepId })}
                className="w-full"
              >
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Review & Approve
              </Button>
            )}
          </div>
        )

      case 'upgrade_required':
        return (
          <div className="space-y-4">
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Upgrade required</h3>
              <p className="text-sm text-slate-600">{event.data?.userActionRequired || event.message}</p>
            </div>

            {event.data?.capExceeded && (
              <Card>
                <CardContent className="pt-4">
                  <p className="text-sm text-slate-600">
                    {event.data.capExceeded.type === 'email' ? 'Emails' : 'Executions'}: {event.data.capExceeded.current} / {event.data.capExceeded.limit}
                  </p>
                </CardContent>
              </Card>
            )}

            <Button
              onClick={() => onAction('upgrade', { planTier: event.data?.planTier })}
              className="w-full"
            >
              <CreditCard className="h-4 w-4 mr-2" />
              Upgrade Plan
            </Button>
          </div>
        )

      default:
        return (
          <div>
            <h3 className="font-semibold text-slate-900 mb-2">What I'm doing</h3>
            <p className="text-sm text-slate-600">{event?.message || 'Processing...'}</p>
          </div>
        )
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Execution Status</SheetTitle>
          <SheetDescription>
            {type === 'assisted_execute_ready' && 'Review and approve this action'}
            {type === 'execution_paused' && 'Action needed to continue'}
            {type === 'integration_required' && 'Connect an integration to continue'}
            {type === 'upgrade_required' && 'Upgrade your plan to continue'}
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6">
          {renderContent()}
        </div>
      </SheetContent>
    </Sheet>
  )
}
