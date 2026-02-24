'use client'

import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ArrowLeft, Clock, CheckCircle2, XCircle, Square } from 'lucide-react'

interface GoalsListPageProps {
  goals: any[]
  metrics: any[]
}

export function GoalsListPage({ goals, metrics }: GoalsListPageProps) {
  const router = useRouter()

  const getGoalMetrics = (goalId: string) => {
    return metrics.filter(m => m.goal_id === goalId)
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'running':
        return <Badge variant="secondary">Running</Badge>
      case 'completed':
        return <Badge variant="success">Completed</Badge>
      case 'paused':
        return <Badge variant="outline">Paused</Badge>
      case 'failed':
        return <Badge variant="destructive">Failed</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const getGoalTypeLabel = (type: string) => {
    switch (type) {
      case 'GET_CLIENTS':
        return 'Get Me Clients'
      case 'APPLY_JOBS':
        return 'Apply Everywhere For Me'
      case 'RUN_SOCIAL':
        return 'Run My Social Media'
      default:
        return type
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted/30 p-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-light">My Goals</h1>
            <p className="text-muted-foreground mt-1">
              {goals.length} goal{goals.length !== 1 ? 's' : ''} total
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => router.push('/')}
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Home
          </Button>
        </div>

        {goals.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground mb-4">No goals yet</p>
              <Button onClick={() => router.push('/')}>
                Create Your First Goal
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {goals.map((goal) => {
              const goalMetrics = getGoalMetrics(goal.id)
              return (
                <Card
                  key={goal.id}
                  className="cursor-pointer hover:shadow-lg transition-shadow"
                  onClick={() => router.push(`/goals/${goal.id}`)}
                >
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="text-xl font-light">
                          {getGoalTypeLabel(goal.type)}
                        </CardTitle>
                        <CardDescription>
                          Started {new Date(goal.created_at).toLocaleString()}
                        </CardDescription>
                      </div>
                      {getStatusBadge(goal.status)}
                    </div>
                  </CardHeader>
                  {goalMetrics.length > 0 && (
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {goalMetrics.map((metric) => (
                          <div key={metric.id} className="text-center">
                            <p className="text-2xl font-light">{metric.value}</p>
                            <p className="text-xs text-muted-foreground mt-1">
                              {metric.key.replace(/_/g, ' ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  )}
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
