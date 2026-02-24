'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Clock, X, CheckCircle2, AlertCircle, PlayCircle } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface NextAction {
  stepId: string
  title: string
  description: string
  capability: string
  executionMode: 'execute' | 'assisted_execute' | 'browser_operator' | 'ask_user' | 'simulate_with_output'
  riskLevel?: 'low' | 'medium' | 'high'
  countdown?: number // seconds until execution
  canCancel?: boolean
}

interface NextActionPreviewProps {
  goalId: string
  runId?: string
}

/**
 * NEXT-ACTION VISIBILITY
 * Shows the next 1-3 actions that will execute
 * Critical trust & safety feature
 */
export function NextActionPreview({ goalId, runId }: NextActionPreviewProps) {
  const [nextActions, setNextActions] = useState<NextAction[]>([])
  const [countdown, setCountdown] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetchNextActions()
    const interval = setInterval(fetchNextActions, 2000) // Poll every 2 seconds
    return () => clearInterval(interval)
  }, [goalId])

  async function fetchNextActions() {
    try {
      const response = await fetch(`/api/goals/${goalId}/next-actions`)
      if (response.ok) {
        const data = await response.json()
        setNextActions(data.actions || [])
        if (data.countdown) {
          setCountdown(data.countdown)
        }
      }
    } catch (error) {
      // Ignore errors, this is optional
    }
  }

  const handleCancelNext = async (stepId: string) => {
    setLoading(true)
    try {
      const response = await fetch(`/api/goals/${goalId}/cancel-next`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stepId }),
      })

      if (!response.ok) {
        throw new Error('Failed to cancel action')
      }

      // Refresh
      fetchNextActions()
    } catch (err: any) {
      alert(`Error: ${err.message || 'Failed to cancel action'}`)
    } finally {
      setLoading(false)
    }
  }

  const getRiskColor = (riskLevel?: string) => {
    switch (riskLevel) {
      case 'low':
        return 'bg-emerald-100 text-emerald-700 border-emerald-200'
      case 'medium':
        return 'bg-amber-100 text-amber-700 border-amber-200'
      case 'high':
        return 'bg-red-100 text-red-700 border-red-200'
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200'
    }
  }

  const getRiskLabel = (riskLevel?: string) => {
    switch (riskLevel) {
      case 'low':
        return '🟢 Auto'
      case 'medium':
        return '🟡 Approval required'
      case 'high':
        return '🔴 Explicit confirmation'
      default:
        return '⚪ Pending'
    }
  }

  const getExecutionModeLabel = (mode: string) => {
    switch (mode) {
      case 'execute':
        return 'Will execute automatically'
      case 'assisted_execute':
        return 'Requires approval'
      case 'browser_operator':
        return 'Browser automation'
      case 'ask_user':
        return 'Needs your input'
      case 'simulate_with_output':
        return 'Will simulate'
      default:
        return mode
    }
  }

  if (nextActions.length === 0) {
    return null
  }

  return (
    <Card className="border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-50/50 shadow-lg">
      <CardContent className="pt-4 pb-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-blue-600" />
              <h3 className="text-sm font-semibold text-slate-900">Next Actions</h3>
            </div>
            {countdown !== null && countdown > 0 && (
              <Badge variant="outline" className="border-blue-300 text-blue-700">
                {countdown}s
              </Badge>
            )}
          </div>

          <div className="space-y-2">
            {nextActions.slice(0, 3).map((action, index) => (
              <div
                key={action.stepId}
                className={cn(
                  "p-3 rounded-lg border bg-white/80",
                  index === 0 ? "border-blue-300 shadow-sm" : "border-slate-200"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-medium text-slate-500">
                        #{index + 1}
                      </span>
                      <Badge className={cn("text-xs", getRiskColor(action.riskLevel))}>
                        {getRiskLabel(action.riskLevel)}
                      </Badge>
                    </div>
                    <p className="text-sm font-medium text-slate-900 mb-1">
                      {action.title}
                    </p>
                    <p className="text-xs text-slate-600 mb-2">
                      {action.description}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs text-slate-500">
                        {getExecutionModeLabel(action.executionMode)}
                      </span>
                      {action.capability && (
                        <Badge variant="outline" className="text-xs border-slate-200">
                          {action.capability}
                        </Badge>
                      )}
                    </div>
                  </div>
                  {index === 0 && action.canCancel && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleCancelNext(action.stepId)}
                      disabled={loading}
                      className="border-red-200 text-red-700 hover:bg-red-50 flex-shrink-0"
                    >
                      <X className="h-3 w-3 mr-1" />
                      Cancel
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {nextActions.length > 3 && (
            <p className="text-xs text-slate-500 text-center">
              +{nextActions.length - 3} more actions queued
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
