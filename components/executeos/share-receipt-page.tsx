'use client'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  CheckCircle2,
  Clock,
  TrendingUp,
  Activity,
  Sparkles,
  Mail,
  Share2,
  ArrowRight,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface ShareReceiptPageProps {
  goal: any
  metrics: any[]
  events: any[]
}

export function ShareReceiptPage({ goal, metrics, events }: ShareReceiptPageProps) {
  const getGoalTitle = () => {
    switch (goal.type) {
      case 'GET_CLIENTS':
        return 'Get Me Clients'
      case 'APPLY_JOBS':
        return 'Apply Everywhere'
      case 'RUN_SOCIAL':
        return 'Run My Social'
      case 'CUSTOM_EXECUTION':
        return goal.intent_text?.substring(0, 60) || 'Custom Goal'
      default:
        return goal.type
    }
  }

  const getGoalColor = () => {
    switch (goal.type) {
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

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return (
          <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Completed
          </Badge>
        )
      case 'running':
        return (
          <Badge className="bg-blue-100 text-blue-700 border-blue-200">
            <Activity className="h-3 w-3 mr-1" />
            Running
          </Badge>
        )
      default:
        return (
          <Badge variant="outline" className="border-slate-300 text-slate-700">
            {status}
          </Badge>
        )
    }
  }

  // Get key metrics
  const emailsSent = metrics.find(m => m.key === 'emails_sent')?.value || 0
  const repliesReceived = metrics.find(m => m.key === 'replies_received')?.value || 0
  const qualifiedLeads = metrics.find(m => m.key === 'qualified_leads')?.value || 0

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        {/* Header */}
        <div className="text-center space-y-4">
          <div className="flex items-center justify-center gap-3">
            <div className={cn("w-16 h-16 rounded-xl bg-gradient-to-br flex items-center justify-center shadow-lg", getGoalColor())}>
              <Activity className="h-8 w-8 text-white" />
            </div>
            <div className="text-left">
              <h1 className="text-4xl font-bold text-slate-900">{getGoalTitle()}</h1>
              <p className="text-sm text-slate-500 mt-1">
                {new Date(goal.created_at).toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
            </div>
          </div>
          {getStatusBadge(goal.status)}
        </div>

        {/* Key Metrics */}
        <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
          <CardHeader>
            <CardTitle className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-slate-600" />
              Results
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {emailsSent > 0 && (
                <div className="text-center">
                  <div className="text-3xl font-bold text-blue-600">{emailsSent}</div>
                  <div className="text-sm text-slate-600 mt-1">Emails Sent</div>
                </div>
              )}
              {repliesReceived > 0 && (
                <div className="text-center">
                  <div className="text-3xl font-bold text-emerald-600">{repliesReceived}</div>
                  <div className="text-sm text-slate-600 mt-1">Replies Received</div>
                </div>
              )}
              {qualifiedLeads > 0 && (
                <div className="text-center">
                  <div className="text-3xl font-bold text-purple-600">{qualifiedLeads}</div>
                  <div className="text-sm text-slate-600 mt-1">Qualified Leads</div>
                </div>
              )}
              {metrics.length === 0 && (
                <div className="text-center col-span-3 text-slate-500">
                  No metrics available yet
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Timeline Highlights */}
        {events.length > 0 && (
          <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm">
            <CardHeader>
              <CardTitle className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Clock className="h-5 w-5 text-slate-600" />
                Execution Highlights
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {events.slice(0, 10).map((event: any) => (
                  <div
                    key={event.id}
                    className="flex items-start gap-3 p-3 rounded-lg bg-slate-50 hover:bg-slate-100 transition-colors"
                  >
                    <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                      {event.kind === 'result' ? (
                        <CheckCircle2 className="h-4 w-4 text-blue-600" />
                      ) : event.kind === 'metric' ? (
                        <TrendingUp className="h-4 w-4 text-purple-600" />
                      ) : (
                        <Sparkles className="h-4 w-4 text-indigo-600" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900">{event.message}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {new Date(event.ts).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* CTA */}
        <Card className="border-2 border-indigo-200 bg-gradient-to-r from-indigo-50 to-purple-50/50 shadow-xl">
          <CardContent className="pt-6 pb-6">
            <div className="text-center space-y-4">
              <div className="flex items-center justify-center gap-2">
                <Sparkles className="h-6 w-6 text-indigo-600" />
                <h3 className="text-2xl font-bold text-slate-900">Want similar results?</h3>
              </div>
              <p className="text-slate-600 max-w-md mx-auto">
                ExecuteOS automates your work and gets real results. Start your first goal in seconds.
              </p>
              <Button
                size="lg"
                onClick={() => window.location.href = '/'}
                className="bg-gradient-to-r from-indigo-600 to-purple-700 hover:from-indigo-700 hover:to-purple-800 text-white font-semibold shadow-lg hover:shadow-xl transition-all"
              >
                Try ExecuteOS Free
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Watermark */}
        <div className="text-center pt-8 pb-4">
          <p className="text-xs text-slate-400">
            Powered by{' '}
            <span className="font-semibold text-slate-500">ExecuteOS</span>
          </p>
        </div>
      </div>
    </div>
  )
}
