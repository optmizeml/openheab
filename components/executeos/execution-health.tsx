'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { TrendingUp, CheckCircle2, XCircle, Clock, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface ExecutionHealth {
  successRate: number
  tasksCompleted: number
  tasksBlocked: number
  averageCompletionTime: number // minutes
  totalGoals: number
  activeGoals: number
}

interface ExecutionHealthProps {
  userId?: string
  goalId?: string
}

/**
 * EXECUTION HEALTH PANEL
 * Shows trust signals: success rate, tasks completed/blocked, completion time
 * Critical retention feature - shows system reliability
 */
export function ExecutionHealth({ userId, goalId }: ExecutionHealthProps) {
  const [health, setHealth] = useState<ExecutionHealth | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchHealth()
    const interval = setInterval(fetchHealth, 30000) // Refresh every 30s
    return () => clearInterval(interval)
  }, [userId, goalId])

  async function fetchHealth() {
    try {
      const url = goalId 
        ? `/api/goals/${goalId}/health`
        : '/api/execution/health'
      const response = await fetch(url)
      if (response.ok) {
        const data = await response.json()
        setHealth(data)
      }
    } catch (error) {
      // Ignore errors
    } finally {
      setLoading(false)
    }
  }

  if (loading || !health) {
    return null
  }

  const getSuccessRateColor = (rate: number) => {
    if (rate >= 80) return 'text-emerald-600'
    if (rate >= 60) return 'text-amber-600'
    return 'text-red-600'
  }

  const getSuccessRateBadge = (rate: number) => {
    if (rate >= 80) return 'bg-emerald-100 text-emerald-700 border-emerald-200'
    if (rate >= 60) return 'bg-amber-100 text-amber-700 border-amber-200'
    return 'bg-red-100 text-red-700 border-red-200'
  }

  return (
    <Card className="border-slate-200 bg-white/80 backdrop-blur-sm shadow-lg">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold text-slate-900 flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-slate-600" />
          Execution Health
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Success Rate */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-slate-600">Success Rate</span>
            <Badge className={cn("text-xs", getSuccessRateBadge(health.successRate))}>
              {health.successRate.toFixed(0)}%
            </Badge>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div
              className={cn(
                "h-2 rounded-full transition-all",
                health.successRate >= 80 ? 'bg-emerald-500' :
                health.successRate >= 60 ? 'bg-amber-500' : 'bg-red-500'
              )}
              style={{ width: `${Math.min(health.successRate, 100)}%` }}
            />
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-100">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 className="h-3 w-3 text-emerald-600" />
              <span className="text-xs font-medium text-emerald-900">Completed</span>
            </div>
            <p className="text-lg font-bold text-emerald-700">{health.tasksCompleted}</p>
          </div>

          <div className="p-2 rounded-lg bg-amber-50 border border-amber-100">
            <div className="flex items-center gap-2 mb-1">
              <AlertCircle className="h-3 w-3 text-amber-600" />
              <span className="text-xs font-medium text-amber-900">Blocked</span>
            </div>
            <p className="text-lg font-bold text-amber-700">{health.tasksBlocked}</p>
          </div>

          <div className="p-2 rounded-lg bg-blue-50 border border-blue-100">
            <div className="flex items-center gap-2 mb-1">
              <Clock className="h-3 w-3 text-blue-600" />
              <span className="text-xs font-medium text-blue-900">Avg Time</span>
            </div>
            <p className="text-lg font-bold text-blue-700">
              {health.averageCompletionTime < 60 
                ? `${Math.round(health.averageCompletionTime)}m`
                : `${Math.round(health.averageCompletionTime / 60)}h`
              }
            </p>
          </div>

          <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="h-3 w-3 text-slate-600" />
              <span className="text-xs font-medium text-slate-900">Active</span>
            </div>
            <p className="text-lg font-bold text-slate-700">{health.activeGoals}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
