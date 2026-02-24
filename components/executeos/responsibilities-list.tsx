/**
 * Responsibilities List
 * Shows all user responsibilities with status and next actions
 */

'use client'

import { useRouter } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Clock, CheckCircle2, Pause, AlertCircle, ArrowRight } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

interface ResponsibilityItem {
  goal: {
    id: string
    type: string
    status: string
    intent_text: string | null
    created_at: string
    started_at: string | null
    completed_at: string | null
  }
  responsibility: {
    id: string
    goal_id: string
    outcome: string
    domain: string
    state: string
    cadence: string
  } | null
}

interface ResponsibilitiesListProps {
  responsibilities: ResponsibilityItem[]
}

export function ResponsibilitiesList({ responsibilities }: ResponsibilitiesListProps) {
  const router = useRouter()

  const getStatusBadge = (status: string, state: string | null) => {
    if (status === 'completed') {
      return (
        <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
          <CheckCircle2 className="h-3 w-3 mr-1" />
          Completed
        </Badge>
      )
    }
    if (status === 'paused' || state === 'blocked') {
      return (
        <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
          <Pause className="h-3 w-3 mr-1" />
          Paused
        </Badge>
      )
    }
    if (state === 'under_converting' || state === 'overloaded') {
      return (
        <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200">
          <AlertCircle className="h-3 w-3 mr-1" />
          Needs input
        </Badge>
      )
    }
    if (status === 'running') {
      return (
        <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
          <Clock className="h-3 w-3 mr-1" />
          Running
        </Badge>
      )
    }
    return (
      <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200">
        {status}
      </Badge>
    )
  }

  const getLastActivity = (goal: ResponsibilityItem['goal']) => {
    if (goal.completed_at) {
      return `Completed ${formatDistanceToNow(new Date(goal.completed_at), { addSuffix: true })}`
    }
    if (goal.started_at) {
      return `Started ${formatDistanceToNow(new Date(goal.started_at), { addSuffix: true })}`
    }
    return `Created ${formatDistanceToNow(new Date(goal.created_at), { addSuffix: true })}`
  }

  const getNextAction = (state: string | null, status: string) => {
    if (status === 'paused' || state === 'blocked') {
      return 'Awaiting input or approval'
    }
    if (state === 'under_converting') {
      return 'Adjusting strategy'
    }
    if (status === 'running') {
      return 'Executing steps'
    }
    return 'Ready to start'
  }

  if (responsibilities.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-600 mb-4">No responsibilities yet.</p>
        <p className="text-sm text-slate-500">Create one using the input above.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-slate-900 mb-4">Your Responsibilities</h2>
      
      <div className="grid gap-4">
        {responsibilities.map((item) => {
          const { goal, responsibility } = item
          const title = responsibility?.outcome || goal.intent_text || `${goal.type} goal`
          
          return (
            <Card
              key={goal.id}
              className="cursor-pointer hover:shadow-md transition-shadow border-slate-200"
              onClick={() => router.push(`/r/${goal.id}`)}
            >
              <CardContent className="p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-semibold text-slate-900 truncate">
                        {title}
                      </h3>
                      {getStatusBadge(goal.status, responsibility?.state || null)}
                    </div>
                    
                    {responsibility?.domain && (
                      <p className="text-xs text-slate-500 mb-2">
                        Detected: {responsibility.domain.charAt(0).toUpperCase() + responsibility.domain.slice(1)}
                      </p>
                    )}
                    
                    <div className="flex items-center gap-4 text-sm text-slate-600">
                      <span>{getLastActivity(goal)}</span>
                      <span>•</span>
                      <span>{getNextAction(responsibility?.state || null, goal.status)}</span>
                    </div>
                  </div>
                  
                  <ArrowRight className="h-5 w-5 text-slate-400 flex-shrink-0" />
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
