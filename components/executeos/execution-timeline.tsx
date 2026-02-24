/**
 * Execution Timeline
 * Chronological feed of real actions with timestamps
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, XCircle, Clock, AlertCircle, Info, ChevronDown, ChevronUp } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { cn } from '@/lib/utils/cn'

interface ExecutionEvent {
  id: string
  kind: string
  message: string
  ts: string
  data_json?: any
}

interface ExecutionTimelineProps {
  goalId: string
  initialEvents: ExecutionEvent[]
}

export function ExecutionTimeline({ goalId, initialEvents }: ExecutionTimelineProps) {
  const [events, setEvents] = useState(initialEvents)
  const [expandedEvents, setExpandedEvents] = useState<Set<string>>(new Set())
  const [sinceTs, setSinceTs] = useState<string | null>(
    initialEvents.length > 0 ? initialEvents[0].ts : null
  )

  useEffect(() => {
    // Poll for new events
    const interval = setInterval(async () => {
      try {
        const url = `/api/goals/${goalId}/events${sinceTs ? `?sinceTs=${sinceTs}` : ''}`
        const response = await fetch(url)
        if (response.ok) {
          const data = await response.json()
          if (data.events && data.events.length > 0) {
            setEvents(prev => [...data.events, ...prev].slice(0, 100)) // Keep last 100
            setSinceTs(data.events[0].ts)
          }
        }
      } catch (error) {
        // Ignore polling errors
      }
    }, 2000)

    return () => clearInterval(interval)
  }, [goalId, sinceTs])

  const getEventIcon = (kind: string) => {
    if (kind.includes('error') || kind.includes('failed')) {
      return <XCircle className="h-4 w-4 text-red-600" />
    }
    if (kind.includes('completed') || kind.includes('sent') || kind.includes('received')) {
      return <CheckCircle2 className="h-4 w-4 text-green-600" />
    }
    if (kind.includes('warning') || kind.includes('paused') || kind.includes('blocked')) {
      return <AlertCircle className="h-4 w-4 text-yellow-600" />
    }
    if (kind.includes('started') || kind.includes('running')) {
      return <Clock className="h-4 w-4 text-blue-600" />
    }
    return <Info className="h-4 w-4 text-slate-600" />
  }

  const getEventBadge = (kind: string) => {
    if (kind.includes('error') || kind.includes('failed')) {
      return <Badge variant="destructive" className="text-xs">Error</Badge>
    }
    if (kind.includes('completed')) {
      return <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">Completed</Badge>
    }
    if (kind.includes('warning')) {
      return <Badge variant="outline" className="text-xs bg-yellow-50 text-yellow-700 border-yellow-200">Warning</Badge>
    }
    return null
  }

  const toggleExpand = (eventId: string) => {
    setExpandedEvents(prev => {
      const next = new Set(prev)
      if (next.has(eventId)) {
        next.delete(eventId)
      } else {
        next.add(eventId)
      }
      return next
    })
  }

  if (events.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500">
        <p className="text-sm">Monitoring...</p>
        <p className="text-xs text-slate-400 mt-1">
          Execution will start soon. I'll show events here as they happen.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {events.map((event) => {
        const isExpanded = expandedEvents.has(event.id)
        const hasDetails = event.data_json && Object.keys(event.data_json).length > 0

        return (
          <div
            key={event.id}
            className={cn(
              "flex gap-3 p-3 rounded-lg border border-slate-200 bg-white",
              event.kind.includes('error') && "border-red-200 bg-red-50/30",
              event.kind.includes('warning') && "border-yellow-200 bg-yellow-50/30"
            )}
          >
            <div className="flex-shrink-0 mt-0.5">
              {getEventIcon(event.kind)}
            </div>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2 mb-1">
                <p className="text-sm text-slate-900 font-medium">{event.message}</p>
                {getEventBadge(event.kind)}
              </div>
              
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>{formatDistanceToNow(new Date(event.ts), { addSuffix: true })}</span>
                {event.data_json?.retryAt && (
                  <>
                    <span>•</span>
                    <span>Retrying in {formatDistanceToNow(new Date(event.data_json.retryAt), { addSuffix: true })}</span>
                  </>
                )}
              </div>

              {hasDetails && (
                <button
                  onClick={() => toggleExpand(event.id)}
                  className="mt-2 text-xs text-slate-600 hover:text-slate-900 flex items-center gap-1"
                >
                  {isExpanded ? (
                    <>
                      <ChevronUp className="h-3 w-3" />
                      Hide details
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3 w-3" />
                      View details
                    </>
                  )}
                </button>
              )}

              {isExpanded && hasDetails && (
                <div className="mt-2 p-2 bg-slate-50 rounded text-xs font-mono text-slate-700 overflow-x-auto">
                  <pre>{JSON.stringify(event.data_json, null, 2)}</pre>
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
