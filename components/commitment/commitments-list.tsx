/**
 * COMMITMENT OWNERSHIP ENGINE - Commitments List Component
 * 
 * PHASE 6: UI showing commitments instead of tasks
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, Clock, AlertTriangle, XCircle } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import type { Commitment } from '@/lib/commitment/commitment-model'

interface CommitmentsListProps {
  organizationId: string
}

export function CommitmentsList({ organizationId }: CommitmentsListProps) {
  const [commitments, setCommitments] = useState<Commitment[]>([])
  const [loading, setLoading] = useState(true)
  const [trustState, setTrustState] = useState<{
    trustLevel: string
    successRate: number
  } | null>(null)

  useEffect(() => {
    loadCommitments()
  }, [organizationId])

  async function loadCommitments() {
    try {
      const res = await fetch(`/api/org/${organizationId}/commitments`)
      const data = await res.json()
      if (data.success) {
        setCommitments(data.commitments || [])
        setTrustState(data.trustState)
      }
    } catch (error) {
      console.error('Failed to load commitments:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="text-center py-8 text-muted-foreground">Loading...</div>
  }

  const healthyCommitments = commitments.filter(c => c.status === 'healthy')
  const dueSoonCommitments = commitments.filter(c => c.status === 'due_soon')
  const overdueCommitments = commitments.filter(c => c.status === 'overdue')
  const violatedCommitments = commitments.filter(c => c.status === 'violated')

  return (
    <div className="space-y-6">
      {/* Trust State Banner */}
      {trustState && (
        <Card className="border-blue-200 bg-blue-50">
          <CardHeader>
            <CardTitle className="text-lg">Trust Level: {trustState.trustLevel}</CardTitle>
            <CardDescription>
              {trustState.successRate.toFixed(1)}% commitment success rate
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold mb-2">You no longer have to remember this</h2>
        <p className="text-muted-foreground">
          {commitments.length} commitment{commitments.length !== 1 ? 's' : ''} being tracked
        </p>
      </div>

      {/* Violated Commitments */}
      {violatedCommitments.length > 0 && (
        <Card className="border-red-200 bg-red-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-red-900">
              <XCircle className="h-5 w-5" />
              Violated ({violatedCommitments.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {violatedCommitments.map((commitment) => (
                <CommitmentCard key={commitment.id} commitment={commitment} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Overdue Commitments */}
      {overdueCommitments.length > 0 && (
        <Card className="border-orange-200 bg-orange-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-orange-900">
              <AlertTriangle className="h-5 w-5" />
              Overdue ({overdueCommitments.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {overdueCommitments.map((commitment) => (
                <CommitmentCard key={commitment.id} commitment={commitment} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Due Soon Commitments */}
      {dueSoonCommitments.length > 0 && (
        <Card className="border-yellow-200 bg-yellow-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-900">
              <Clock className="h-5 w-5" />
              Due Soon ({dueSoonCommitments.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {dueSoonCommitments.map((commitment) => (
                <CommitmentCard key={commitment.id} commitment={commitment} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Healthy Commitments */}
      {healthyCommitments.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              Healthy ({healthyCommitments.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {healthyCommitments.map((commitment) => (
                <CommitmentCard key={commitment.id} commitment={commitment} />
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {commitments.length === 0 && (
        <Card>
          <CardContent className="text-center py-8 text-muted-foreground">
            <p>No commitments tracked yet</p>
            <p className="text-sm mt-2">Commitments will be detected automatically from your activity</p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function CommitmentCard({ commitment }: { commitment: Commitment }) {
  const daysUntil = Math.ceil(
    (commitment.expectedNextOccurrence.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  )

  const statusColors = {
    healthy: 'bg-green-50 border-green-200',
    due_soon: 'bg-yellow-50 border-yellow-200',
    overdue: 'bg-orange-50 border-orange-200',
    violated: 'bg-red-50 border-red-200',
  }

  return (
    <div className={cn('p-3 border rounded-lg', statusColors[commitment.status])}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <p className="font-medium">{commitment.title}</p>
          <p className="text-sm text-muted-foreground mt-1">
            {commitment.category} • {commitment.expectedCadence}
          </p>
          {commitment.domain && (
            <p className="text-xs text-muted-foreground mt-1">{commitment.domain}</p>
          )}
        </div>
        <div className="text-right">
          <Badge variant="outline" className={cn(
            commitment.status === 'healthy' && 'bg-green-100 text-green-700',
            commitment.status === 'due_soon' && 'bg-yellow-100 text-yellow-700',
            commitment.status === 'overdue' && 'bg-orange-100 text-orange-700',
            commitment.status === 'violated' && 'bg-red-100 text-red-700',
          )}>
            {commitment.status.replace('_', ' ')}
          </Badge>
          {commitment.status === 'healthy' && (
            <p className="text-xs text-muted-foreground mt-1">
              {daysUntil > 0 ? `in ${daysUntil}d` : 'today'}
            </p>
          )}
        </div>
      </div>
      {commitment.occurrenceCount > 0 && (
        <p className="text-xs text-muted-foreground mt-2">
          Fulfilled {commitment.occurrenceCount} time{commitment.occurrenceCount !== 1 ? 's' : ''}
        </p>
      )}
    </div>
  )
}
