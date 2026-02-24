/**
 * GUARANTEE SYSTEM - Assurance View Component
 * 
 * PHASE 5: Replace activity with Assurance View
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Shield, CheckCircle2, AlertTriangle, Eye, RefreshCw, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import type { Guarantee, GuaranteeStatus } from '@/lib/guarantee/guarantee-model'

interface AssuranceViewProps {
  userId: string
}

export function AssuranceView({ userId }: AssuranceViewProps) {
  const [guarantees, setGuarantees] = useState<Guarantee[]>([])
  const [loading, setLoading] = useState(true)
  const [summary, setSummary] = useState<{
    active: number
    watching: number
    degraded: number
    broken: number
    total: number
  } | null>(null)

  useEffect(() => {
    loadGuarantees()
  }, [userId])

  async function loadGuarantees() {
    try {
      const response = await fetch('/api/guarantees')
      const data = await response.json()

      if (data.success) {
        setGuarantees(data.guarantees || [])
        
        // Calculate summary
        const active = data.guarantees.filter((g: Guarantee) => g.status === 'active').length
        const watching = data.guarantees.filter((g: Guarantee) => g.status === 'watching').length
        const degraded = data.guarantees.filter((g: Guarantee) => g.status === 'degraded').length
        const broken = data.guarantees.filter((g: Guarantee) => g.status === 'broken').length

        setSummary({
          active,
          watching,
          degraded,
          broken,
          total: data.guarantees.length,
        })
      }
    } catch (error) {
      console.error('Failed to load guarantees:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Assurance View
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8">
            <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Protected Areas
          </CardTitle>
          <CardDescription>
            Life areas covered by guarantees
          </CardDescription>
        </CardHeader>
        <CardContent>
          {summary && (
            <div className="grid grid-cols-4 gap-4 mb-6">
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">{summary.active}</div>
                <div className="text-sm text-muted-foreground">Active</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{summary.watching}</div>
                <div className="text-sm text-muted-foreground">Watching</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-yellow-600">{summary.degraded}</div>
                <div className="text-sm text-muted-foreground">Needs Attention</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-red-600">{summary.broken}</div>
                <div className="text-sm text-muted-foreground">Broken</div>
              </div>
            </div>
          )}

          {guarantees.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <p>No guarantees yet.</p>
              <p className="text-sm mt-2">Guarantees will be suggested based on your behavior.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {guarantees.map((guarantee) => (
                <GuaranteeCard key={guarantee.id} guarantee={guarantee} />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function GuaranteeCard({ guarantee }: { guarantee: Guarantee }) {
  const statusConfig = getStatusConfig(guarantee.status)
  const lastMaintained = formatTimeAgo(guarantee.lastMaintainedAt)

  return (
    <div className={cn(
      'p-4 rounded-lg border',
      statusConfig.bgColor
    )}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            {statusConfig.icon}
            <h4 className="font-medium">{guarantee.description}</h4>
            <Badge variant="outline" className={statusConfig.badgeColor}>
              {guarantee.status}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mb-2">
            Scope: {guarantee.scope}
          </p>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span>Confidence: {Math.round(guarantee.confidence * 100)}%</span>
            <span>Last maintained: {lastMaintained}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function getStatusConfig(status: GuaranteeStatus): {
  icon: JSX.Element
  bgColor: string
  badgeColor: string
} {
  switch (status) {
    case 'active':
      return {
        icon: <CheckCircle2 className="h-5 w-5 text-green-600" />,
        bgColor: 'bg-green-50 border-green-200',
        badgeColor: 'bg-green-100 text-green-700 border-green-300',
      }
    case 'watching':
      return {
        icon: <Eye className="h-5 w-5 text-blue-600" />,
        bgColor: 'bg-blue-50 border-blue-200',
        badgeColor: 'bg-blue-100 text-blue-700 border-blue-300',
      }
    case 'degraded':
      return {
        icon: <AlertTriangle className="h-5 w-5 text-yellow-600" />,
        bgColor: 'bg-yellow-50 border-yellow-200',
        badgeColor: 'bg-yellow-100 text-yellow-700 border-yellow-300',
      }
    case 'broken':
      return {
        icon: <AlertTriangle className="h-5 w-5 text-red-600" />,
        bgColor: 'bg-red-50 border-red-200',
        badgeColor: 'bg-red-100 text-red-700 border-red-300',
      }
  }
}

function formatTimeAgo(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffHours < 1) {
    return 'Just now'
  } else if (diffHours < 24) {
    return `${diffHours}h ago`
  } else if (diffDays < 7) {
    return `${diffDays}d ago`
  } else {
    return date.toLocaleDateString()
  }
}
