/**
 * Daily Summary
 * Shows what the system handled since last check
 */

'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { CheckCircle2, Clock } from 'lucide-react'

interface DailySummaryProps {
  userId: string
}

export function DailySummary({ userId }: DailySummaryProps) {
  const [summary, setSummary] = useState<{
    completed: number
    inProgress: number
    blocked: number
    recentActions: string[]
  } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchSummary() {
      try {
        // Get recent events across all user goals
        const eventsResponse = await fetch(`/api/goals/recent-events?userId=${userId}&limit=6`)
        const eventsData = eventsResponse.ok ? await eventsResponse.json() : { events: [] }

        // Count completed vs blocked
        const completed = (eventsData.events || []).filter((e: any) => 
          e.kind?.includes('completed') || e.kind?.includes('sent') || e.kind?.includes('received')
        ).length
        const blocked = (eventsData.events || []).filter((e: any) => 
          e.kind?.includes('blocked') || e.kind?.includes('paused')
        ).length

        setSummary({
          completed,
          inProgress: 0, // Will be calculated from active goals
          blocked,
          recentActions: (eventsData.events || []).slice(0, 6).map((e: any) => e.message || `${e.kind}: ${e.data_json?.description || ''}`),
        })
      } catch (error) {
        console.error('Failed to fetch summary:', error)
      } finally {
        setLoading(false)
      }
    }

    fetchSummary()
    // Refresh every 5 minutes
    const interval = setInterval(fetchSummary, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [userId])

  if (loading) {
    return (
      <Card className="mb-8 border-slate-200">
        <CardContent className="p-4">
          <div className="animate-pulse">
            <div className="h-4 bg-slate-200 rounded w-1/3 mb-2"></div>
            <div className="h-3 bg-slate-200 rounded w-2/3"></div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!summary || (summary.completed === 0 && summary.inProgress === 0 && summary.blocked === 0)) {
    return (
      <Card className="mb-8 border-slate-200 bg-slate-50/50">
        <CardContent className="p-4">
          <p className="text-sm text-slate-600">
            All quiet — I'm monitoring.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="mb-8 border-slate-200">
      <CardContent className="p-4">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Here's what I handled since you last checked
        </h3>
        <div className="space-y-2">
          {summary.recentActions.length > 0 ? (
            summary.recentActions.map((action, i) => (
              <div key={i} className="flex items-start gap-2 text-sm text-slate-600">
                <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                <span>{action}</span>
              </div>
            ))
          ) : (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <Clock className="h-4 w-4 text-slate-400" />
              <span>Monitoring and ready to execute</span>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
