/**
 * Permission Card Component
 * 
 * Fast, clear, viral permission requests with:
 * - Time-bounded (1 hour / 24 hours / forever)
 * - Scope-bounded (draft only / send only / read only)
 * - One-tap approve
 * - Preview content
 * - Risk label
 * - Undo/mitigation link
 * - Audit log
 */

'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
// Select and Checkbox components not available, using basic select/input instead
import { 
  Mail, 
  Globe, 
  Calendar, 
  MessageSquare, 
  CreditCard, 
  Shield, 
  Clock, 
  Eye, 
  Edit, 
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react'

export type PermissionPrimitive = 'READ' | 'WRITE' | 'SEND' | 'SUBMIT' | 'PAY' | 'ADMIN'

export type PermissionScope = {
  service: string
  account?: string
  workspace?: string
  thread?: string
  task?: string
  timeWindow?: {
    duration: number // minutes
    expiresAt?: string
  }
  rateLimits?: {
    perHour?: number
    perDay?: number
  }
}

export type PermissionDuration = '1hour' | '24hours' | 'this_thread' | '7days' | '30days' | 'forever'

export interface PermissionCardProps {
  id: string
  title: string
  description: string
  /** One sentence: why we need this permission (Phase 5) */
  whyWeNeedThis?: string
  primitive: PermissionPrimitive
  scope: PermissionScope
  preview?: {
    content?: string
    recipient?: string
    subject?: string
    url?: string
    amount?: string
  }
  riskLevel?: 'low' | 'medium' | 'high'
  requiresApproval?: boolean
  onApprove: (duration: PermissionDuration, scope: PermissionScope) => Promise<void>
  onDeny: () => Promise<void>
  onRevoke?: () => Promise<void>
  onEdit?: () => void
  showUndo?: boolean
  onUndo?: () => Promise<void>
  auditLog?: Array<{
    action: string
    timestamp: string
    user?: string
  }>
}

export function PermissionCard({
  id,
  title,
  description,
  whyWeNeedThis,
  primitive,
  scope,
  preview,
  riskLevel = 'medium',
  requiresApproval = false,
  onApprove,
  onDeny,
  onRevoke,
  onEdit,
  showUndo = false,
  onUndo,
  auditLog,
}: PermissionCardProps) {
  const [duration, setDuration] = useState<PermissionDuration>('24hours')
  const [loading, setLoading] = useState(false)
  const [approved, setApproved] = useState(false)
  const [denied, setDenied] = useState(false)

  const handleApprove = async () => {
    setLoading(true)
    try {
      await onApprove(duration, scope)
      setApproved(true)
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
      setDenied(true)
    } catch (error) {
      console.error('Denial error:', error)
    } finally {
      setLoading(false)
    }
  }

  const getIcon = () => {
    switch (primitive) {
      case 'READ':
        return <Eye className="h-5 w-5" />
      case 'WRITE':
        return <Edit className="h-5 w-5" />
      case 'SEND':
        return <Send className="h-5 w-5" />
      case 'SUBMIT':
        return <Globe className="h-5 w-5" />
      case 'PAY':
        return <CreditCard className="h-5 w-5" />
      case 'ADMIN':
        return <Shield className="h-5 w-5" />
    }
  }

  const getRiskBadge = () => {
    switch (riskLevel) {
      case 'high':
        return <Badge variant="destructive" className="flex items-center gap-1">
          <AlertTriangle className="h-3 w-3" />
          High Risk
        </Badge>
      case 'medium':
        return <Badge className="bg-yellow-500 flex items-center gap-1">
          <AlertTriangle className="h-3 w-3" />
          Medium Risk
        </Badge>
      case 'low':
        return <Badge className="bg-green-500 flex items-center gap-1">
          <CheckCircle2 className="h-3 w-3" />
          Low Risk
        </Badge>
    }
  }

  const getScopeDisplay = () => {
    const parts: string[] = []
    if (scope.service) parts.push(scope.service)
    if (scope.account) parts.push(`Account: ${scope.account}`)
    if (scope.workspace) parts.push(`Workspace: ${scope.workspace}`)
    if (scope.task) parts.push(`Task: ${scope.task}`)
    return parts.join(' • ')
  }

  const getDurationLabel = (dur: PermissionDuration) => {
    switch (dur) {
      case '1hour':
        return '1 hour'
      case '24hours':
        return '24 hours'
      case 'this_thread':
        return 'This thread only'
      case '7days':
        return '7 days'
      case '30days':
        return '30 days'
      case 'forever':
        return 'Forever'
    }
  }

  if (approved) {
    return (
      <Card className="border-green-500 bg-green-50 dark:bg-green-950">
        <CardContent className="pt-6">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="h-6 w-6 text-green-600" />
              <div>
                <p className="font-semibold text-green-900 dark:text-green-100">Permission Approved</p>
                <p className="text-sm text-green-700 dark:text-green-300">
                  {title} approved for {getDurationLabel(duration)}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              {onRevoke && (
                <Button variant="outline" size="sm" onClick={onRevoke} disabled={loading}>
                  Revoke
                </Button>
              )}
              {showUndo && onUndo && (
                <Button variant="outline" size="sm" onClick={onUndo}>
                  Undo
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (denied) {
    return (
      <Card className="border-red-500 bg-red-50 dark:bg-red-950">
        <CardContent className="pt-6">
          <div className="flex items-center gap-3">
            <XCircle className="h-6 w-6 text-red-600" />
            <div>
              <p className="font-semibold text-red-900 dark:text-red-100">Permission Denied</p>
              <p className="text-sm text-red-700 dark:text-red-300">This action will not be executed.</p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-2">
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-full bg-primary/10 p-2">
              {getIcon()}
            </div>
            <div className="flex-1">
              <CardTitle className="text-lg">{title}</CardTitle>
              <CardDescription className="mt-1">{description}</CardDescription>
            </div>
          </div>
          {getRiskBadge()}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Scope Display */}
        <div>
          <Label className="text-xs text-muted-foreground">Scope</Label>
          <p className="text-sm font-medium">{getScopeDisplay()}</p>
        </div>

        {whyWeNeedThis && (
          <p className="text-sm text-muted-foreground italic">Why we need this: {whyWeNeedThis}</p>
        )}

        {/* Preview */}
        {preview && (
          <div className="rounded-lg border bg-muted/50 p-3">
            <Label className="text-xs text-muted-foreground mb-2 block">Preview</Label>
            {preview.recipient && (
              <p className="text-sm">
                <span className="font-medium">To:</span> {preview.recipient}
              </p>
            )}
            {preview.subject && (
              <p className="text-sm">
                <span className="font-medium">Subject:</span> {preview.subject}
              </p>
            )}
            {preview.url && (
              <p className="text-sm">
                <span className="font-medium">URL:</span> {preview.url}
              </p>
            )}
            {preview.amount && (
              <p className="text-sm">
                <span className="font-medium">Amount:</span> {preview.amount}
              </p>
            )}
            {preview.content && (
              <div className="mt-2 text-sm text-muted-foreground">
                <p className="line-clamp-3">{preview.content}</p>
              </div>
            )}
            {onEdit && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onEdit}
                className="mt-2"
              >
                Edit
              </Button>
            )}
          </div>
        )}

        {/* Duration Selector */}
        <div>
          <Label htmlFor={`duration-${id}`} className="text-xs text-muted-foreground mb-2 block">
            Duration
          </Label>
          <select 
            id={`duration-${id}`}
            value={duration} 
            onChange={(e) => setDuration(e.target.value as PermissionDuration)}
            className="w-full px-3 py-2 border rounded-md"
          >
            <option value="1hour">1 hour</option>
            <option value="24hours">24 hours</option>
            <option value="this_thread">This thread only</option>
            <option value="7days">7 days</option>
            <option value="30days">30 days</option>
            <option value="forever">Forever</option>
          </select>
        </div>

        {/* Rate Limits Display */}
        {scope.rateLimits && (
          <div className="rounded-lg border bg-muted/50 p-3">
            <Label className="text-xs text-muted-foreground mb-2 block">Rate Limits</Label>
            {scope.rateLimits.perHour && (
              <p className="text-sm">
                <Clock className="h-3 w-3 inline mr-1" />
                {scope.rateLimits.perHour} per hour
              </p>
            )}
            {scope.rateLimits.perDay && (
              <p className="text-sm">
                <Clock className="h-3 w-3 inline mr-1" />
                {scope.rateLimits.perDay} per day
              </p>
            )}
          </div>
        )}

        {/* Audit Log */}
        {auditLog && auditLog.length > 0 && (
          <div className="rounded-lg border bg-muted/50 p-3">
            <Label className="text-xs text-muted-foreground mb-2 block">Recent Activity</Label>
            <div className="space-y-1">
              {auditLog.slice(0, 3).map((log, idx) => (
                <p key={idx} className="text-xs text-muted-foreground">
                  {log.action} • {new Date(log.timestamp).toLocaleString()}
                </p>
              ))}
            </div>
          </div>
        )}
      </CardContent>

      <CardFooter className="flex gap-2">
        <Button
          variant="outline"
          onClick={handleDeny}
          disabled={loading}
          className="flex-1"
        >
          Deny
        </Button>
        <Button
          onClick={handleApprove}
          disabled={loading}
          className="flex-1"
        >
          {loading ? 'Approving...' : 'Approve'}
        </Button>
      </CardFooter>
    </Card>
  )
}

/**
 * Permission Card List - Shows multiple permission requests
 */
export function PermissionCardList({
  permissions,
  onApprove,
  onDeny,
}: {
  permissions: Omit<PermissionCardProps, 'onApprove' | 'onDeny'>[]
  onApprove: (id: string, duration: PermissionDuration, scope: PermissionScope) => Promise<void>
  onDeny: (id: string) => Promise<void>
}) {
  return (
    <div className="space-y-4">
      {permissions.map((permission) => (
        <PermissionCard
          key={permission.id}
          {...permission}
          onApprove={(duration, scope) => onApprove(permission.id, duration, scope)}
          onDeny={() => onDeny(permission.id)}
        />
      ))}
    </div>
  )
}
