'use client'

import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { AlertCircle, Mail, Globe, MessageSquare, CheckCircle2, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

interface ActionPreview {
  type: 'email' | 'browser' | 'form' | 'dm' | 'other'
  title: string
  description: string
  details: Record<string, any>
  riskLevel: 'low' | 'medium' | 'high'
  canEdit: boolean
}

interface ApprovalModalProps {
  open: boolean
  onClose: () => void
  stepId: string
  goalId: string
  preview: ActionPreview | null
  onApprove: (editedDetails?: Record<string, any>) => Promise<void>
  onDeny: () => Promise<void>
}

export function ApprovalModal({
  open,
  onClose,
  stepId,
  goalId,
  preview,
  onApprove,
  onDeny,
}: ApprovalModalProps) {
  const [loading, setLoading] = useState(false)
  const [editedDetails, setEditedDetails] = useState<Record<string, any>>({})

  useEffect(() => {
    if (preview) {
      setEditedDetails(preview.details)
    }
  }, [preview])

  if (!preview) {
    return null
  }

  const handleApprove = async () => {
    setLoading(true)
    try {
      await onApprove(preview.canEdit ? editedDetails : undefined)
      onClose()
    } catch (error) {
      console.error('Approval error:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDeny = async () => {
    setLoading(true)
    try {
      await onDeny()
      onClose()
    } catch (error) {
      console.error('Denial error:', error)
    } finally {
      setLoading(false)
    }
  }

  const getRiskBadge = () => {
    switch (preview.riskLevel) {
      case 'high':
        return <Badge variant="destructive">High Risk</Badge>
      case 'medium':
        return <Badge className="bg-yellow-500">Medium Risk</Badge>
      case 'low':
        return <Badge className="bg-green-500">Low Risk</Badge>
    }
  }

  const getIcon = () => {
    switch (preview.type) {
      case 'email':
        return <Mail className="h-5 w-5" />
      case 'browser':
      case 'form':
        return <Globe className="h-5 w-5" />
      case 'dm':
        return <MessageSquare className="h-5 w-5" />
      default:
        return <AlertCircle className="h-5 w-5" />
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {getIcon()}
            {preview.title}
            {getRiskBadge()}
          </DialogTitle>
          <DialogDescription>{preview.description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Email Preview */}
          {preview.type === 'email' && (
            <div className="space-y-3">
              <div>
                <Label className="text-sm font-semibold">To:</Label>
                <p className="text-sm text-slate-700">{preview.details.to}</p>
              </div>
              <div>
                <Label className="text-sm font-semibold">Subject:</Label>
                {preview.canEdit ? (
                  <Textarea
                    value={editedDetails.subject || preview.details.subject}
                    onChange={(e) => setEditedDetails({ ...editedDetails, subject: e.target.value })}
                    className="mt-1"
                    rows={2}
                  />
                ) : (
                  <p className="text-sm text-slate-700">{preview.details.subject}</p>
                )}
              </div>
              <div>
                <Label className="text-sm font-semibold">Body:</Label>
                {preview.canEdit ? (
                  <Textarea
                    value={editedDetails.body || preview.details.body}
                    onChange={(e) => setEditedDetails({ ...editedDetails, body: e.target.value })}
                    className="mt-1"
                    rows={8}
                  />
                ) : (
                  <div className="mt-1 p-3 bg-slate-50 rounded-md border border-slate-200">
                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{preview.details.body}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Browser Preview */}
          {preview.type === 'browser' && (
            <div className="space-y-3">
              <div>
                <Label className="text-sm font-semibold">URL:</Label>
                <p className="text-sm text-slate-700 break-all">{preview.details.url}</p>
              </div>
              {preview.details.fields && (
                <div>
                  <Label className="text-sm font-semibold">Fields to Fill:</Label>
                  <div className="mt-1 p-3 bg-slate-50 rounded-md border border-slate-200">
                    {Object.entries(preview.details.fields).map(([key, value]) => (
                      <div key={key} className="text-sm mb-2">
                        <span className="font-medium">{key}:</span> <span className="text-slate-600">{String(value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-md">
                <p className="text-sm text-yellow-800">
                  <AlertCircle className="h-4 w-4 inline mr-1" />
                  This action will be executed in a browser. Make sure the details are correct before approving.
                </p>
              </div>
            </div>
          )}

          {/* DM Preview */}
          {preview.type === 'dm' && (
            <div className="space-y-3">
              <div>
                <Label className="text-sm font-semibold">Recipient:</Label>
                <p className="text-sm text-slate-700">{preview.details.recipient}</p>
              </div>
              <div>
                <Label className="text-sm font-semibold">Message:</Label>
                {preview.canEdit ? (
                  <Textarea
                    value={editedDetails.message || preview.details.message}
                    onChange={(e) => setEditedDetails({ ...editedDetails, message: e.target.value })}
                    className="mt-1"
                    rows={6}
                  />
                ) : (
                  <div className="mt-1 p-3 bg-slate-50 rounded-md border border-slate-200">
                    <p className="text-sm text-slate-700 whitespace-pre-wrap">{preview.details.message}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Generic Preview */}
          {preview.type === 'other' && (
            <div className="p-3 bg-slate-50 rounded-md border border-slate-200">
              <p className="text-sm text-slate-700">{preview.description}</p>
              {preview.details.capabilities && (
                <p className="text-xs text-slate-500 mt-2">
                  Capabilities: {preview.details.capabilities.join(', ')}
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleDeny} disabled={loading}>
            <XCircle className="h-4 w-4 mr-2" />
            Deny
          </Button>
          <Button onClick={handleApprove} disabled={loading} className="bg-green-600 hover:bg-green-700">
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
