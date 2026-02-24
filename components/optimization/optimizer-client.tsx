'use client'

/**
 * PHASE 7: Optimizer Client Component
 */

import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertTriangle, CheckCircle2, TrendingUp, Pause, Play } from 'lucide-react'

interface OptimizerClientProps {
  userId: string
  systemFrozen: boolean
  activeVariants: any[]
  recentLogs: any[]
  insights: any[]
}

export function OptimizerClient({
  userId,
  systemFrozen,
  activeVariants,
  recentLogs,
  insights,
}: OptimizerClientProps) {
  const [frozen, setFrozen] = useState(systemFrozen)
  const [loading, setLoading] = useState(false)

  const handleFreezeToggle = async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/optimizer/freeze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          freeze: !frozen,
          reason: frozen ? 'Unfrozen by founder' : 'Frozen by founder',
        }),
      })
      
      if (res.ok) {
        setFrozen(!frozen)
      }
    } catch (error) {
      console.error('Failed to toggle freeze:', error)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Control Panel */}
      <Card>
        <CardHeader>
          <CardTitle>System Control</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-600 mb-2">
                {frozen
                  ? 'System is frozen. No automatic optimizations will occur.'
                  : 'System is active. Automatic optimizations are running.'}
              </p>
            </div>
            <Button
              onClick={handleFreezeToggle}
              disabled={loading}
              variant={frozen ? 'default' : 'destructive'}
            >
              {frozen ? (
                <>
                  <Play className="h-4 w-4 mr-2" />
                  Unfreeze System
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4 mr-2" />
                  Freeze System
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Active Experiments */}
      <Card>
        <CardHeader>
          <CardTitle>Active Experiments</CardTitle>
        </CardHeader>
        <CardContent>
          {activeVariants.length === 0 ? (
            <p className="text-slate-600">No active experiments</p>
          ) : (
            <div className="space-y-4">
              {activeVariants.map((variant) => (
                <div key={variant.id} className="p-4 bg-slate-50 rounded-lg">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-slate-900">{variant.element_key}</p>
                      <p className="text-sm text-slate-600 mt-1">{variant.variant}</p>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-emerald-900">
                        {parseFloat(variant.performance_score || '0').toFixed(1)}%
                      </div>
                      <p className="text-xs text-slate-600">
                        {variant.users_exposed} users exposed
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Changes */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Auto Changes</CardTitle>
        </CardHeader>
        <CardContent>
          {recentLogs.length === 0 ? (
            <p className="text-slate-600">No changes yet</p>
          ) : (
            <div className="space-y-3">
              {recentLogs.map((log) => (
                <div key={log.id} className="p-3 bg-emerald-50 rounded-lg border border-emerald-200">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-medium text-emerald-900">{log.element_key}</p>
                      <p className="text-sm text-emerald-700 mt-1">
                        Changed from "{log.old_value}" to "{log.new_value}"
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center gap-1 text-emerald-900">
                        <TrendingUp className="h-4 w-4" />
                        <span className="font-bold">+{parseFloat(log.improvement_percent || '0').toFixed(1)}%</span>
                      </div>
                      <p className="text-xs text-emerald-700 mt-1">
                        {new Date(log.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Active Insights */}
      <Card>
        <CardHeader>
          <CardTitle>Active Insights</CardTitle>
        </CardHeader>
        <CardContent>
          {insights.length === 0 ? (
            <p className="text-slate-600">No active insights</p>
          ) : (
            <div className="space-y-3">
              {insights.map((insight) => (
                <div key={insight.id} className="p-3 bg-amber-50 rounded-lg border border-amber-200">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-medium text-amber-900 capitalize">
                        {insight.insightType} at {insight.location}
                      </p>
                      <p className="text-sm text-amber-700 mt-1">
                        Affects {insight.affectedPercent.toFixed(1)}% of users
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-medium text-amber-900">
                        {(insight.confidence * 100).toFixed(0)}% confidence
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
