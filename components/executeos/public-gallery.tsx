'use client'

import { useRouter } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  CheckCircle2,
  Activity,
  Sparkles,
  ArrowRight,
  Filter,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface PublicGalleryProps {
  goals: any[]
  metricsByGoal: Record<string, any[]>
  selectedType?: string
}

export function PublicGallery({ goals, metricsByGoal, selectedType }: PublicGalleryProps) {
  const router = useRouter()

  const getGoalTitle = (goal: any) => {
    switch (goal.type) {
      case 'GET_CLIENTS':
        return 'Get Me Clients'
      case 'APPLY_JOBS':
        return 'Apply Everywhere'
      case 'RUN_SOCIAL':
        return 'Run My Social'
      case 'CUSTOM_EXECUTION':
        return goal.intent_text?.substring(0, 50) || 'Custom Goal'
      default:
        return goal.type
    }
  }

  const getGoalColor = (type: string) => {
    switch (type) {
      case 'GET_CLIENTS':
        return 'from-blue-500 to-blue-600'
      case 'APPLY_JOBS':
        return 'from-emerald-500 to-emerald-600'
      case 'RUN_SOCIAL':
        return 'from-purple-500 to-purple-600'
      default:
        return 'from-slate-500 to-slate-600'
    }
  }

  const getKeyMetric = (goalId: string) => {
    const metrics = metricsByGoal[goalId] || []
    const emailsSent = metrics.find(m => m.key === 'emails_sent')?.value || 0
    const repliesReceived = metrics.find(m => m.key === 'replies_received')?.value || 0
    const qualifiedLeads = metrics.find(m => m.key === 'qualified_leads')?.value || 0
    
    if (emailsSent > 0) return `${emailsSent} emails sent`
    if (repliesReceived > 0) return `${repliesReceived} replies`
    if (qualifiedLeads > 0) return `${qualifiedLeads} qualified leads`
    return 'In progress'
  }

  const goalTypes = [
    { value: '', label: 'All Goals' },
    { value: 'GET_CLIENTS', label: 'Get Clients' },
    { value: 'APPLY_JOBS', label: 'Apply Jobs' },
    { value: 'RUN_SOCIAL', label: 'Run Social' },
    { value: 'CUSTOM_EXECUTION', label: 'Custom' },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="flex items-center justify-center gap-2">
            <Sparkles className="h-8 w-8 text-indigo-600" />
            <h1 className="text-4xl font-bold text-slate-900">Execution Gallery</h1>
          </div>
          <p className="text-lg text-slate-600 max-w-2xl mx-auto">
            See real results from ExecuteOS users. Every goal here was executed automatically.
          </p>
        </div>

        {/* Filters */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <Filter className="h-4 w-4 text-slate-500" />
          {goalTypes.map((type) => (
            <Button
              key={type.value}
              variant={selectedType === type.value ? 'default' : 'outline'}
              size="sm"
              onClick={() => {
                if (type.value) {
                  router.push(`/gallery?type=${type.value}`)
                } else {
                  router.push('/gallery')
                }
              }}
              className={cn(
                selectedType === type.value
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              )}
            >
              {type.label}
            </Button>
          ))}
        </div>

        {/* Gallery Grid */}
        {goals.length === 0 ? (
          <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
            <CardContent className="pt-12 pb-12 text-center">
              <Sparkles className="h-12 w-12 text-slate-300 mx-auto mb-4" />
              <p className="text-lg font-semibold text-slate-700">No public goals yet</p>
              <p className="text-sm text-slate-500 mt-2">
                Be the first to share your execution results!
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {goals.map((goal) => {
              const metrics = metricsByGoal[goal.id] || []
              const keyMetric = getKeyMetric(goal.id)

              return (
                <Card
                  key={goal.id}
                  className="border-0 shadow-lg bg-white/80 backdrop-blur-sm hover:shadow-xl transition-all cursor-pointer"
                  onClick={() => router.push(`/goals/${goal.id}/share`)}
                >
                  <CardContent className="pt-6">
                    <div className="space-y-4">
                      {/* Goal Header */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className={cn("w-10 h-10 rounded-lg bg-gradient-to-br flex items-center justify-center flex-shrink-0", getGoalColor(goal.type))}>
                            <Activity className="h-5 w-5 text-white" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <h3 className="font-semibold text-slate-900 truncate">
                              {getGoalTitle(goal)}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {new Date(goal.created_at).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                        {goal.status === 'completed' ? (
                          <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            Done
                          </Badge>
                        ) : (
                          <Badge className="bg-blue-100 text-blue-700 border-blue-200">
                            <Activity className="h-3 w-3 mr-1" />
                            Running
                          </Badge>
                        )}
                      </div>

                      {/* Key Metric */}
                      <div className="pt-2 border-t border-slate-100">
                        <p className="text-sm font-medium text-slate-700">{keyMetric}</p>
                      </div>

                      {/* View Button */}
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full border-slate-200 text-slate-700 hover:bg-slate-50"
                        onClick={(e) => {
                          e.stopPropagation()
                          router.push(`/goals/${goal.id}/share`)
                        }}
                      >
                        View Results
                        <ArrowRight className="ml-2 h-3 w-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}

        {/* CTA */}
        <Card className="border-2 border-indigo-200 bg-gradient-to-r from-indigo-50 to-purple-50/50 shadow-xl">
          <CardContent className="pt-6 pb-6">
            <div className="text-center space-y-4">
              <h3 className="text-2xl font-bold text-slate-900">Want to see your results here?</h3>
              <p className="text-slate-600 max-w-md mx-auto">
                Start your first goal and share your execution results with the world.
              </p>
              <Button
                size="lg"
                onClick={() => router.push('/')}
                className="bg-gradient-to-r from-indigo-600 to-purple-700 hover:from-indigo-700 hover:to-purple-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all"
              >
                Get Started Free
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
