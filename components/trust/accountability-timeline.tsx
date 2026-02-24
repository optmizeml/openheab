/**
 * TRUST INFRASTRUCTURE LAYER - Accountability Timeline UI
 * 
 * PHASE 5: Display immutable timeline of all changes
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, XCircle, Clock, RotateCcw } from 'lucide-react'

interface AccountabilityLogEntry {
  id: string
  changeDescription: string
  verificationStatus: 'pending' | 'verified' | 'failed' | 'reversed'
  reversibilityStatus: 'reversible' | 'reversing' | 'reversed' | 'irreversible' | 'expired'
  proofAvailable: boolean
  loggedAt: string
  actionRecord?: {
    domain: string
    actionType: string
    reversible: boolean
    confidenceLevel: string
  }
}

interface AccountabilityTimelineProps {
  userId: string
}

export function AccountabilityTimeline({ userId }: AccountabilityTimelineProps) {
  const [entries, setEntries] = useState<AccountabilityLogEntry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadLog()
  }, [userId])

  async function loadLog() {
    try {
      const res = await fetch('/api/trust/accountability-log?limit=50')
      if (res.ok) {
        const data = await res.json()
        setEntries(data.log || [])
      }
    } catch (error) {
      console.error('Failed to load accountability log:', error)
    } finally {
      setLoading(false)
    }
  }

  function getStatusIcon(status: string) {
    switch (status) {
      case 'verified':
        return <CheckCircle2 className="h-4 w-4 text-green-600" />
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-600" />
      case 'reversed':
        return <RotateCcw className="h-4 w-4 text-blue-600" />
      default:
        return <Clock className="h-4 w-4 text-amber-600" />
    }
  }

  function formatDate(dateString: string): string {
    const date = new Date(dateString)
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  if (loading) {
    return <Card><CardContent className="p-4">Loading accountability log...</CardContent></Card>
  }

  if (entries.length === 0) {
    return (
      <Card>
        <CardContent className="p-4 text-center text-slate-500">
          No actions recorded yet. All ExecutionOS changes will appear here.
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Everything ExecutionOS Has Changed</CardTitle>
        <p className="text-sm text-slate-500">
          Immutable timeline of all real-world changes
        </p>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="flex items-start gap-4 p-4 border rounded-lg hover:bg-slate-50"
            >
              <div className="mt-1">{getStatusIcon(entry.verificationStatus)}</div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <p className="font-medium text-slate-900">{entry.changeDescription}</p>
                  <Badge variant="outline" className="text-xs">
                    {entry.verificationStatus}
                  </Badge>
                  {entry.actionRecord?.reversible && (
                    <Badge variant="outline" className="text-xs text-blue-600">
                      {entry.reversibilityStatus}
                    </Badge>
                  )}
                  {entry.proofAvailable && (
                    <Badge variant="outline" className="text-xs text-green-600">
                      Proof
                    </Badge>
                  )}
                </div>
                {entry.actionRecord && (
                  <div className="text-sm text-slate-500 mb-1">
                    <span>{entry.actionRecord.domain}</span>
                    {entry.actionRecord.confidenceLevel && (
                      <span className="ml-2">
                        • Confidence: {entry.actionRecord.confidenceLevel}
                      </span>
                    )}
                  </div>
                )}
                <p className="text-xs text-slate-400">{formatDate(entry.loggedAt)}</p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
