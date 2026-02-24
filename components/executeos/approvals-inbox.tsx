/**
 * Approvals Inbox Component
 * Shows all pending approvals with preview and approve/deny
 */

'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { CheckCircle2, XCircle, Mail, AlertCircle, Loader2, Edit } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface Approval {
  id: string
  goal_id: string
  message: string
  data_json?: any
  ts: string
}

interface ApprovalsInboxProps {
  approvals: Approval[]
  goalsMap: Map<string, { id: string; type: string; intent_text: string | null }>
}

export function ApprovalsInbox({ approvals, goalsMap }: ApprovalsInboxProps) {
  const [processing, setProcessing] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<Map<string, string>>(new Map())

  const handleApprove = async (approvalId: string, goalId: string, editedContent?: string) => {
    setProcessing(prev => new Set(prev).add(approvalId))
    try {
      const response = await fetch(`/api/goals/${goalId}/approve-step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: approvalId,
          editedContent,
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to approve')
      }

      // Remove from list (optimistic update)
      window.location.reload()
    } catch (error: any) {
      alert(`Error: ${error.message}`)
    } finally {
      setProcessing(prev => {
        const next = new Set(prev)
        next.delete(approvalId)
        return next
      })
    }
  }

  const handleDeny = async (approvalId: string, goalId: string) => {
    setProcessing(prev => new Set(prev).add(approvalId))
    try {
      const response = await fetch(`/api/goals/${goalId}/deny-step`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventId: approvalId,
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to deny')
      }

      window.location.reload()
    } catch (error: any) {
      alert(`Error: ${error.message}`)
    } finally {
      setProcessing(prev => {
        const next = new Set(prev)
        next.delete(approvalId)
        return next
      })
    }
  }

  const getActionIcon = (actionType: string) => {
    if (actionType.includes('email') || actionType.includes('message')) {
      return <Mail className="h-5 w-5 text-blue-600" />
    }
    return <AlertCircle className="h-5 w-5 text-yellow-600" />
  }

  const getRiskLabel = (riskLevel?: string) => {
    if (riskLevel === 'low') {
      return <Badge className="bg-green-50 text-green-700 border-green-200">🟢 Low risk</Badge>
    }
    if (riskLevel === 'high') {
      return <Badge className="bg-red-50 text-red-700 border-red-200">🔴 High risk</Badge>
    }
    return <Badge className="bg-yellow-50 text-yellow-700 border-yellow-200">🟡 Medium risk</Badge>
  }

  const canEdit = (approval: Approval) => {
    const actionType = approval.data_json?.actionType || ''
    return actionType.includes('email') || actionType.includes('message')
  }

  if (approvals.length === 0) {
    return (
      <Card className="border-slate-200">
        <CardContent className="p-12 text-center">
          <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-900 mb-2">
            All caught up
          </h3>
          <p className="text-slate-600">
            No approvals needed right now. I'll notify you when something needs your input.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      {approvals.map((approval) => {
        const goal = goalsMap.get(approval.goal_id)
        const actionType = approval.data_json?.actionType || 'action'
        const preview = approval.data_json?.preview || {}
        const riskLevel = approval.data_json?.riskLevel || 'medium'
        const isProcessing = processing.has(approval.id)
        const isEditing = editing.has(approval.id)
        const editedContent = editing.get(approval.id) || preview.content || ''

        return (
          <Card
            key={approval.id}
            className={cn(
              "border-slate-200",
              riskLevel === 'high' && "border-red-200 bg-red-50/30"
            )}
          >
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    {getActionIcon(actionType)}
                    <CardTitle className="text-lg">
                      {preview.title || approval.message}
                    </CardTitle>
                  </div>
                  {goal && (
                    <CardDescription>
                      From: {goal.intent_text || goal.type}
                    </CardDescription>
                  )}
                </div>
                {getRiskLabel(riskLevel)}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Preview */}
              <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                <p className="text-sm font-medium text-slate-900 mb-2">What will happen:</p>
                <p className="text-sm text-slate-700 mb-3">
                  {preview.description || approval.message}
                </p>
                
                {preview.content && (
                  <div className="mt-3">
                    {isEditing && canEdit(approval) ? (
                      <Textarea
                        value={editedContent}
                        onChange={(e) => setEditing(new Map(editing).set(approval.id, e.target.value))}
                        rows={4}
                        className="w-full text-sm"
                      />
                    ) : (
                      <div className="bg-white rounded p-3 border border-slate-200 text-sm text-slate-700 whitespace-pre-wrap">
                        {preview.content}
                      </div>
                    )}
                  </div>
                )}

                {preview.recipient && (
                  <p className="text-xs text-slate-500 mt-2">
                    To: {preview.recipient}
                  </p>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-2">
                {isEditing && canEdit(approval) ? (
                  <>
                    <Button
                      onClick={() => handleApprove(approval.id, approval.goal_id, editedContent)}
                      disabled={isProcessing}
                      className="flex-1 bg-green-600 hover:bg-green-700"
                    >
                      {isProcessing ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                          Approve with edits
                        </>
                      )}
                    </Button>
                    <Button
                      onClick={() => {
                        const next = new Map(editing)
                        next.delete(approval.id)
                        setEditing(next)
                      }}
                      variant="outline"
                      disabled={isProcessing}
                    >
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    {canEdit(approval) && (
                      <Button
                        onClick={() => setEditing(new Map(editing).set(approval.id, preview.content || ''))}
                        variant="outline"
                        disabled={isProcessing}
                        className="flex-1 sm:flex-initial"
                      >
                        <Edit className="mr-2 h-4 w-4" />
                        Edit
                      </Button>
                    )}
                    <Button
                      onClick={() => handleApprove(approval.id, approval.goal_id)}
                      disabled={isProcessing}
                      className="flex-1 bg-green-600 hover:bg-green-700"
                    >
                      {isProcessing ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="mr-2 h-4 w-4" />
                          Approve
                        </>
                      )}
                    </Button>
                    <Button
                      onClick={() => handleDeny(approval.id, approval.goal_id)}
                      variant="destructive"
                      disabled={isProcessing}
                      className="flex-1 sm:flex-initial"
                    >
                      <XCircle className="mr-2 h-4 w-4" />
                      Deny
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
